import { Profile, User } from '@generated/prisma/client'
import { processIntrospectGeneration } from '@processor/introspect.processor'
import { cache } from '@repo/cache.repo'
import { UserRegistrationData } from '@schema/auth.schema'
import { TicketData } from '@schema/ticket.schema'
import { isProfileAuthorizedThisApp } from '@service/apps.service'
import { AuditService } from '@service/audit.service'
import { verifyPasswd } from '@service/auth.service'
import { isEmailCanSend, sendEmail, sendOTPEmail, verifyOTP } from '@service/mailer.service'
import { PassportGuard } from '@service/passportguard.service'
import { checkPasswd } from '@service/passwd.service'
import { findPrimaryProfileByUser, findProfile, findProfileListByUser } from '@service/profile.service'
import { createSession, revokeAllSessionsForUser, SessionData } from '@service/session.service'
import { findTicket, updateTicketData } from '@service/ticket.service'
import { editUser, isEmailUnique, recordUserLastLogin } from '@service/user.service'
import { createUser, findUser } from '@service/user.service'
import emailTemplates from '@template/mailTemplates'
import { omitDeepKeys, structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export const processUserRegister = async (userData: UserRegistrationData, OTP?: string) => {
    logger.debug('processor/auth', 'Processing user registration', omitDeepKeys(userData, ['password']))

    const lockKey = `user:${userData.email.toLowerCase()}:lock:registering`
    try {
        const LockOperation = await cache.lock(lockKey, 60)
        if (!LockOperation)
            return structuredReturn(
                false,
                429,
                'Too many registration attempts for this email. Please try again later.'
            )

        const checkPasswdResult = await checkPasswd(userData.password)
        if (!checkPasswdResult.status)
            return structuredReturn(
                false,
                checkPasswdResult.code || 400,
                checkPasswdResult.message || 'Password does not meet complexity requirements'
            )

        if (!OTP) {
            const emailUniqueResult = await isEmailUnique(userData.email)
            if (!emailUniqueResult.status)
                return structuredReturn(false, emailUniqueResult.code, emailUniqueResult.message)

            const checkIfCanSendResult = await isEmailCanSend(userData.email, 'user.register.OTP')
            if (!checkIfCanSendResult.status)
                return structuredReturn(false, checkIfCanSendResult.code, checkIfCanSendResult.message)

            const guardDecision = await PassportGuard.evaluateAction('user.sendOTP')
            if (!guardDecision.allowed)
                return structuredReturn(false, 429, 'Too many OTP requests. Please try again later.')

            logger.debug('processor/auth', 'Starting sending OTP for user registration', { email: userData.email })

            const sendResult = await sendOTPEmail(userData.email, 'user.register.OTP', 10, 6)
            if (!sendResult.status) return structuredReturn(false, sendResult.code, sendResult.message)

            return structuredReturn(true, 200, 'OTP sent successfully. Please check your email.', { sentOTP: true })
        }

        const verifyResult = await verifyOTP(userData.email, 'user.register.OTP', OTP)
        if (!verifyResult.status) return structuredReturn(false, verifyResult.code, verifyResult.message)

        // 验证是否在短时间内注册大量账户
        const guardDecision = await PassportGuard.evaluateAction('user.register.attempt')
        if (!guardDecision.allowed)
            return structuredReturn(false, 429, 'Too many registration attempts. Please try again later.')

        const registrationResult = await createUser(userData)
        if (!registrationResult.status || !registrationResult.data) {
            AuditService.recordAudit({
                action: 'user.account.register.failed',
                details: { identifier: userData.email, errorReason: registrationResult.message || 'Unknown error' }
            })

            return structuredReturn(
                false,
                registrationResult.code || 500,
                registrationResult.message || 'Failed to register user'
            )
        }
        logger.info('processor/auth', 'User registered successfully', { userId: registrationResult.data.id })

        const structuredUserData = {
            id: registrationResult.data.id,
            email: registrationResult.data.email,
            username: registrationResult.data.username,
            globalRole: registrationResult.data.globalRole,
            createdAt: registrationResult.data.createdAt,
            updatedAt: registrationResult.data.updatedAt,
            lastLoginAt: registrationResult.data.lastLoginAt
        }

        // 注册成功审计已由 createUser 内部记录，此处不再重复

        const sendWelcome = await sendEmail(
            userData.email,
            '[MIAOMC] 欢迎加入 MIAOMC！',
            emailTemplates.welcomeEmail({ username: registrationResult.data.username })
        )

        if (!sendWelcome.status)
            logger.warn('processor/auth', 'Failed to send welcome email after registration', {
                userId: registrationResult.data.id
            })

        // 生成用户 Session
        const sessionResult = await createSession('id', registrationResult.data.id, true)
        if (!sessionResult.status || !sessionResult.data)
            logger.warn('processor/auth', 'Failed to create session after registration', {
                userId: registrationResult.data.id,
                errorReason: sessionResult.message || 'Unknown error'
            })

        return structuredReturn(true, 201, 'User registered successfully', {
            user: structuredUserData,
            session: sessionResult.data
        })
    } catch (error) {
        AuditService.recordAudit({
            action: 'user.account.register.failed',
            details: {
                identifier: userData.email,
                errorReason: error instanceof Error ? error.message : 'Unknown error'
            }
        })
        return serviceErrorHandler(error, 'processor/auth', 'Error processing user registration')
    } finally {
        await cache.unlock(lockKey)
    }
}

export const processUserLogin = async (identifier: 'email' | 'username', value: string, passwd: string) => {
    logger.debug('processor/auth', 'Processing user login', { identifier, value })

    try {
        const guardDecision = await PassportGuard.evaluateAction('user.login.attempt')
        if (!guardDecision.allowed)
            return structuredReturn(false, 429, 'Too many login attempts. Please try again later.')

        const passwdVerifyResult = await verifyPasswd(identifier, value, passwd)
        if (!passwdVerifyResult.status || !passwdVerifyResult.data?.compare) {
            AuditService.recordAudit({
                action: 'user.account.login.failed',
                details: {
                    identifier: `${identifier}:${value}`,
                    errorReason: passwdVerifyResult.message || 'Invalid credentials'
                }
            })

            // Passport Guard 计数操作
            void PassportGuard.count('user.login.failed')

            return structuredReturn(
                false,
                passwdVerifyResult.code || 400,
                passwdVerifyResult.message || 'Invalid credentials'
            )
        }

        const findUserResult = await findUser(identifier, value)
        if (!findUserResult.status || !findUserResult.data) {
            AuditService.recordAudit({
                action: 'user.account.login.failed',
                details: {
                    identifier: `${identifier}:${value}`,
                    errorReason: findUserResult.message || 'User not found'
                }
            })
            return structuredReturn(false, 404, 'User not found')
        }
        const userData = findUserResult.data

        const sessionResult = await createSession('id', userData.id, true)
        if (!sessionResult.status || !sessionResult.data) {
            AuditService.recordAudit({
                action: 'user.account.login.failed',
                details: {
                    identifier: `${identifier}:${value}`,
                    errorReason: sessionResult.message || 'Failed to create session'
                }
            })
            return structuredReturn(
                false,
                sessionResult.code || 500,
                sessionResult.message || 'Failed to create session'
            )
        }

        void recordUserLastLogin(userData.id)
        return structuredReturn(true, 200, 'User logged in successfully', sessionResult.data)
    } catch (error) {
        return serviceErrorHandler(error, 'processor/auth', 'Error processing user login')
    }
}

export const processProfileSelect = async (userId: string, profileId: string, ticket: string) => {
    logger.debug('processor/auth', 'Processing profile selection', { profileId })

    let appId: string | undefined = undefined
    try {
        const ticketData = await findTicket(ticket)
        if (!ticketData.status || !ticketData.data)
            return structuredReturn(false, ticketData.code || 400, ticketData.message || 'Invalid ticket')

        appId = ticketData.data.appId

        const profileData = await findProfile(profileId)
        if (!profileData.status || !profileData.data)
            return structuredReturn(false, profileData.code || 404, profileData.message || 'Profile not found')

        if (profileData.data.userId !== userId) {
            // 攻击行为：尝试选择不属于自己的 Profile
            AuditService.recordSecurityLog({
                action: 'security.dangerouslyRequest.selectProfileThatNotBelongToUser',
                details: {
                    userId,
                    profileId,
                    appId
                }
            })
            PassportGuard.count('user.profile.selectThatNotBelongToUser')
            return structuredReturn(false, 403, 'This profile does not belong to the user')
        }

        // 这里不做 Guard 评估了，毕竟已经登录了，选个配置文件而已，过于严格反而不好
        const isProfileAllowed = await isProfileAuthorizedThisApp(profileId, appId)
        if (!isProfileAllowed) {
            AuditService.recordAudit({
                action: 'client.introspect.generate.failed',
                details: {
                    profileId,
                    appId,
                    errorReason: 'Profile not authorized for this app'
                },
                userId,
                profileId: profileId
            })
            return structuredReturn(false, 403, 'This profile is not authorized to use this app')
        }

        const createIntrospectResult = await processIntrospectGeneration(profileId, appId)
        if (!createIntrospectResult.status || !createIntrospectResult.data)
            return structuredReturn(
                false,
                createIntrospectResult.code || 500,
                createIntrospectResult.message || 'Failed to generate introspect token'
            )

        const itData = createIntrospectResult.data.tokenData
        const it = createIntrospectResult.data.token

        const ticketDataToUpdate = {
            userId: itData.userId,
            profileId: itData.profileId,
            appId: itData.appId,
            introspectToken: it,
            allowRedeem: true,
            isProcessed: true
        } as Partial<TicketData>

        // 跟新 Ticket 数据
        const updateTicketResult = await updateTicketData(ticket, ticketDataToUpdate)
        if (!updateTicketResult.status)
            return structuredReturn(
                false,
                updateTicketResult.code || 500,
                updateTicketResult.message || 'Failed to update ticket with introspect token'
            )

        AuditService.recordAudit({
            action: 'client.introspect.generate.success',
            details: {
                profileId: itData.profileId,
                appId: itData.appId,
                introspectToken: it.slice(0, 8) + '....'
            },
            userId: itData.userId,
            profileId: itData.profileId
        })
        return structuredReturn(true, 200, 'Profile selected successfully', { redirect: ticketData.data.redirectUrl })
    } catch (error) {
        AuditService.recordAudit({
            action: 'client.introspect.generate.failed',
            details: {
                profileId,
                appId: appId || 'unknown',
                errorReason: error instanceof Error ? error.message : 'Unknown error'
            }
        })
        return serviceErrorHandler(error, 'processor/auth', 'Error processing profile selection')
    }
}

export const processReadCurrent = async (sessionData: SessionData) => {
    logger.debug('processor/auth', 'Processing read current session data', { userId: sessionData.userId })

    try {
        const userId = sessionData.userId

        let finalData: { isPrimary: boolean } & ({ profiles: Profile[] } | { primaryProfile: Profile })

        // isPrimary 语义：primary session 由登录/注册直接创建，代表用户本人操作，因此返回全部 profiles；
        // 非 primary session（如通过 profileId 从 verifier 生成）仅返回主要 profile，
        // 供前端展示"你应该用哪个 Profile 登录"的安全提示。
        if (sessionData.isPrimary) {
            const myProfiles = await findProfileListByUser(userId)
            if (!myProfiles.status || !myProfiles.data)
                return structuredReturn(
                    false,
                    myProfiles.code || 500,
                    myProfiles.message || 'Failed to fetch user profiles'
                )
            const safeProfiles = omitDeepKeys(myProfiles.data, ['deletedAt'])

            finalData = {
                isPrimary: true,
                profiles: safeProfiles
            }
        } else {
            const findResult = await findPrimaryProfileByUser(userId)
            if (!findResult.status || !findResult.data)
                return structuredReturn(
                    false,
                    findResult.code || 500,
                    findResult.message || 'Failed to fetch primary profile'
                )

            const safeProfile = omitDeepKeys(findResult.data, ['deletedAt'])
            finalData = {
                isPrimary: false,
                primaryProfile: safeProfile
            }
        }

        // 用来验证最终数据结构是否正确，必须包含 isPrimary 字段，且为 boolean 类型
        if ('isPrimary' in finalData && typeof finalData.isPrimary === 'boolean') {
            return structuredReturn(true, 200, 'Current session data fetched successfully', finalData)
        }

        // sessionData 中缺失 isPrimary 字段，数据结构不合法
        return structuredReturn(false, 500, 'Invalid session data: missing isPrimary field')
    } catch (error) {
        return serviceErrorHandler(error, 'processor/auth', 'Error processing read current session data')
    }
}

export type ProcessUserUpdatePatch = Partial<Pick<User, 'email' | 'username' | 'password' | 'displayName'>>
export const processUserUpdate = async (
    userId: string,
    patch: ProcessUserUpdatePatch,
    credentials?: { OTP?: string; password?: string }
) => {
    logger.debug('processor/auth', 'Processing user update', { userId, patch: omitDeepKeys(patch, ['password']) })

    try {
        const dataToArray = Object.entries(patch).filter(([, v]) => v != null && v !== undefined)
        if (dataToArray.length === 0 || dataToArray.length > 1)
            return structuredReturn(
                false,
                400,
                'Only one field can be updated at a time, and at least one field must be provided'
            )

        if (patch.password) {
            const checkPasswdResult = await checkPasswd(patch.password)
            if (!checkPasswdResult.status)
                return structuredReturn(
                    false,
                    checkPasswdResult.code || 400,
                    checkPasswdResult.message || 'Password does not meet complexity requirements'
                )
        }

        if (patch.email) {
            const checkUniqueResult = await isEmailUnique(patch.email)
            if (!checkUniqueResult.status && checkUniqueResult.data?.isUnique === false) {
                return structuredReturn(false, checkUniqueResult.code, checkUniqueResult.message)
            }
        }

        let needCredential = { password: false, OTP: false }
        if (patch.password) needCredential.password = true
        if (patch.email) needCredential.OTP = true

        const findUserResult = await findUser('id', userId)
        if (!findUserResult.status || !findUserResult.data)
            return structuredReturn(false, findUserResult.code || 404, findUserResult.message || 'User not found')
        const userData = findUserResult.data

        if (needCredential.OTP) {
            const userEmail = userData.email

            if (!credentials?.OTP) {
                const checkIfCanSendResult = await isEmailCanSend(userEmail, 'user.changeEmail.OTP')
                if (!checkIfCanSendResult.status)
                    return structuredReturn(false, checkIfCanSendResult.code, checkIfCanSendResult.message)

                const sendResult = await sendOTPEmail(userEmail, 'user.changeEmail.OTP', 10, 6)

                if (!sendResult.status) return structuredReturn(false, sendResult.code, sendResult.message)
                return structuredReturn(true, 200, 'OTP sent successfully. Please check your email.', { sentOTP: true })
            }

            const verifyResult = await verifyOTP(userData.email, 'user.changeEmail.OTP', credentials.OTP)
            if (!verifyResult.status) return structuredReturn(false, verifyResult.code, verifyResult.message)
        }

        if (needCredential.password) {
            if (!credentials?.password)
                return structuredReturn(false, 400, 'Current password is required to change password')

            const verifyPasswdResult = await verifyPasswd('id', userId, credentials.password)
            if (!verifyPasswdResult.status || !verifyPasswdResult.data?.compare)
                return structuredReturn(false, verifyPasswdResult.code || 400, 'Invalid password credential')
        }

        // 此处必然只有一个字段需要更新，所以直接取第一个即可
        const updateResult = await editUser(userId, patch)
        if (!updateResult.status || !updateResult.data)
            return structuredReturn(false, updateResult.code || 500, updateResult.message || 'Failed to update user')

        return structuredReturn(true, 200, 'User updated successfully')
    } catch (error) {
        return serviceErrorHandler(error, 'processor/auth', 'Error processing user update')
    }
}

export const processUserFindPasswd = async (
    identifier: 'email' | 'username',
    value: string,
    newPasswd: string,
    OTP?: string
) => {
    logger.debug('processor/auth', 'Processing user find password', { identifier, value })

    try {
        const checkPasswdResult = await checkPasswd(newPasswd)
        if (!checkPasswdResult.status)
            return structuredReturn(
                false,
                checkPasswdResult.code || 400,
                checkPasswdResult.message || 'Password does not meet complexity requirements'
            )

        // 找到对应用户
        const findUserResult = await findUser(identifier, value)
        if (!findUserResult.status || !findUserResult.data)
            return structuredReturn(false, findUserResult.code || 404, findUserResult.message || 'User not found')

        const userData = findUserResult.data
        if (!OTP) {
            const isEmailCanSendResult = await isEmailCanSend(userData.email, 'user.resetPassword.OTP')
            if (!isEmailCanSendResult.status)
                return structuredReturn(false, isEmailCanSendResult.code, isEmailCanSendResult.message)

            const sendResult = await sendOTPEmail(userData.email, 'user.resetPassword.OTP', 10, 6)
            if (!sendResult.status) return structuredReturn(false, sendResult.code, sendResult.message)

            return structuredReturn(true, 200, 'OTP sent successfully. Please check your email.', { sentOTP: true })
        }

        const verifyResult = await verifyOTP(userData.email, 'user.resetPassword.OTP', OTP)
        if (!verifyResult.status) return structuredReturn(false, verifyResult.code, verifyResult.message)

        const updateUserPasswd = await editUser(userData.id, { password: newPasswd })
        if (!updateUserPasswd.status || !updateUserPasswd.data)
            return structuredReturn(
                false,
                updateUserPasswd.code || 500,
                updateUserPasswd.message || 'Failed to update user password'
            )

        // 密码已更改，撤销该用户所有已有 Session 和 Introspect，防止旧凭据继续有效
        await revokeAllSessionsForUser(userData.id)

        return structuredReturn(true, 200, 'Password found successfully')
    } catch (error) {
        return serviceErrorHandler(error, 'processor/auth', 'Error processing user find password')
    }
}
