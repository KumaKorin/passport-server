import { cache } from '@repo/cache.repo'
import { UserRegistrationData } from '@schema/auth.schema'
import { AuditService } from '@service/audit.service'
import { verifyPasswd } from '@service/auth.service'
import { isEmailCanSend, sendEmail, sendOTPEmail, verifyOTP } from '@service/mailer.service'
import { PassportGuard } from '@service/passportguard.service'
import { checkPasswd } from '@service/passwd.service'
import { createSession } from '@service/session.service'
import { createUser } from '@service/user.service'
import emailTemplates from '@template/mailTemplates'
import { objectToSnakeCase, omitDeepKeys, structuredReturn } from '@util/common.util'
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
            const checkIfCanSendResult = await isEmailCanSend(userData.email, 'user.register.OTP')
            if (!checkIfCanSendResult.status)
                return structuredReturn(false, checkIfCanSendResult.code, checkIfCanSendResult.message)

            const guardDecision = await PassportGuard.evaluateAction('user.sendOTP')
            if (!guardDecision.allowed)
                return structuredReturn(false, 429, 'Too many OTP requests. Please try again later.')

            logger.debug('processor/auth', 'Starting sending OTP for user registration', { email: userData.email })

            const sendResult = await sendOTPEmail(userData.email, 'user.register.OTP', 10, 3)
            if (!sendResult.status) return structuredReturn(false, sendResult.code, sendResult.message)

            return structuredReturn(true, 200, 'OTP sent successfully. Please check your email.')
        }

        if (OTP) {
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

            AuditService.recordAudit({
                action: 'user.account.register.success',
                userId: registrationResult.data.id,
                details: {
                    userId: registrationResult.data.id
                }
            })

            const sendWelcome = await sendEmail(
                userData.email,
                '[MIAOMC] 欢迎加入 MIAOMC！',
                emailTemplates.welcomeEmail({ username: registrationResult.data.username })
            )
            if (!sendWelcome.status)
                logger.warn('processor/auth', 'Failed to send welcome email after registration', {
                    userId: registrationResult.data.id
                })

            const toSnakeCase = objectToSnakeCase(structuredUserData)
            return structuredReturn(true, 201, 'User registered successfully', { user: toSnakeCase })
        }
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
        const passwdVerifyResult = await verifyPasswd(identifier, value, passwd)
        if (!passwdVerifyResult.status) {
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
        PassportGuard.count('user.login.attempt')

        const guardDecision = await PassportGuard.evaluateAction('user.login.attempt')
        if (!guardDecision.allowed)
            return structuredReturn(false, 429, 'Too many login attempts. Please try again later.')

        const sessionResult = await createSession(identifier, true)
        if (!sessionResult.status || !sessionResult.data) {
            AuditService.recordAudit({
                action: 'user.account.login.failed',
                details: {
                    identifier: `${identifier}:${value}`,
                    errorReason: sessionResult.message || 'Failed to create session'
                }
            })
        }

        return structuredReturn(true, 200, 'User logged in successfully', sessionResult.data)
    } catch (error) {
        return serviceErrorHandler(error, 'processor/auth', 'Error processing user login')
    }
}
