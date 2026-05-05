import { Prisma } from '@generated/prisma/browser'
import { cache } from '@repo/cache.repo'
import { runInTransaction } from '@repo/index.repo'
import { batchDeletePairwiseByProfile } from '@repo/pairwise.repo'
import { batchDeleteProfileAuthorizedAppsByUser, batchDeleteProfilesByUser } from '@repo/profile.repo'
import { batchDeleteUserAuthorizedApps, deleteUser, insertUser, readUser, readUserProfileList } from '@repo/user.repo'
import { UserRegistrationData } from '@schema/auth.schema'
import { AuditService } from '@service/audit.service'
import { checkPasswd, hashPasswd } from '@service/passwd.service'
import { omitDeepKeys, structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'
import { generateUsername } from '@util/user.util'

export const createUser = async (userData: UserRegistrationData) => {
    logger.debug('service/user', 'Creating user', { email: userData.email, username: userData.username })

    const { password, email } = userData
    const lockKey = `user:${userData.email}:lock:creating`
    let username = userData.username

    if (!userData.email || !userData.password) {
        return structuredReturn(false, 400, 'Email and password are required')
    }

    try {
        const lockOperation = await cache.lock(lockKey, 30)
        if (!lockOperation) return structuredReturn(false, 429, 'User creation is already in progress. Please wait.')

        const passwdCheckResult = await checkPasswd(password)
        if (!passwdCheckResult.status) {
            // 审计操作 user.account.register.failed
            AuditService.recordAudit({
                action: 'user.account.register.failed',
                details: {
                    identifier: email,
                    errorReason: passwdCheckResult.message || 'Password does not meet requirements'
                }
            })
            return structuredReturn(false, 400, passwdCheckResult.message || 'Password does not meet requirements')
        }

        if (!username) {
            const usernameResult = await generateUsername()
            if (!usernameResult.status || !usernameResult.data) {
                // 审计操作 user.account.register.failed
                AuditService.recordAudit({
                    action: 'user.account.register.failed',
                    details: {
                        identifier: email,
                        errorReason: usernameResult.message || 'Failed to generate username'
                    }
                })

                return structuredReturn(false, 500, usernameResult.message || 'Failed to generate username')
            }
            username = usernameResult.data as string
        }

        const passwdHashResult = await hashPasswd(password)
        if (!passwdHashResult.status || !passwdHashResult.data)
            return structuredReturn(false, 500, passwdHashResult.message || 'Failed to hash password')

        const hashedPasswd = passwdHashResult.data as string
        const insertResult = await insertUser(email, username, hashedPasswd)
        if (!insertResult.status) return structuredReturn(false, 500, insertResult.message || 'Failed to create user')

        const safeUsrData = omitDeepKeys(insertResult.data, ['password'])

        // 审计操作 user.account.register.success
        AuditService.recordAudit({
            action: 'user.account.register.success',
            details: { userId: safeUsrData!.id }
        })
        return structuredReturn(true, 201, 'User created successfully', safeUsrData)
    } catch (err) {
        return serviceErrorHandler(err, 'service/user', 'Error creating user')
    } finally {
        await cache.unlock(lockKey)
    }
}

export const removeUser = async (userId: string, reason: string) => {
    logger.debug('service/user', 'Removing user', { userId })

    const lockKey = `user:${userId}:lock:deleting`

    try {
        const lockOperation = await cache.lock(lockKey, 60 * 60)
        if (!lockOperation) return structuredReturn(false, 429, 'User deletion is already in progress. Please wait.')

        const isUserExistResult = await readUser('id', userId)
        if (!isUserExistResult.status)
            return structuredReturn(false, isUserExistResult.code || 500, isUserExistResult.message || 'User not found')

        const readUserProfileResult = await readUserProfileList('id', userId)
        if (!readUserProfileResult.status)
            return structuredReturn(
                false,
                readUserProfileResult.code || 500,
                readUserProfileResult.message || 'Failed to read user profiles'
            )

        const profileIds: string[] = []

        if ((readUserProfileResult.data || []).length > 0) {
            readUserProfileResult.data?.map((profile) => profileIds.push(profile.id))
        }

        await runInTransaction(async () => {
            // 第一步：标记删除 Profile 关联 App 的 Pairwise 记录
            const pairwiseDeleteResult = await batchDeletePairwiseByProfile(profileIds)
            if (!pairwiseDeleteResult.status)
                throw new Error(pairwiseDeleteResult.message || 'Failed to delete pairwise records for user profiles')

            // 第二步：硬删除 Profile 授权的 App 关联记录（ProfileAuthorizedApp）
            const profileAuthAppDelResult = await batchDeleteProfileAuthorizedAppsByUser(userId, 'delAll')
            if (!profileAuthAppDelResult.status)
                throw new Error(profileAuthAppDelResult.message || 'Failed to delete authorized apps for user profiles')

            // 第三步：标记删除 Profile 记录
            const profileDelResult = await batchDeleteProfilesByUser(userId, 'delAll')
            if (!profileDelResult.status) throw new Error(profileDelResult.message || 'Failed to delete user profiles')

            // 第四步：标记删除 User 授权的 App 关联记录（UserAuthorizedApp）
            const userAuthAppDelResult = await batchDeleteUserAuthorizedApps(userId, 'delAll')
            if (!userAuthAppDelResult.status)
                throw new Error(userAuthAppDelResult.message || 'Failed to delete authorized apps for user')

            // 第五步：标记删除 User 记录
            const userDelResult = await deleteUser(userId)
            if (!userDelResult.status) throw new Error(userDelResult.message || 'Failed to delete user')
        })

        // 审计操作 user.account.delete
        AuditService.recordAudit({
            action: 'user.account.delete.success',
            details: { userId, reason },
            userId
        })

        // TODO：不要忘记在用户删除后撤销其所有会话，确保安全

        return structuredReturn(true, 200, 'User removed successfully')
    } catch (err) {
        // 审计操作 user.account.delete.failed
        AuditService.recordAudit({
            action: 'user.account.delete.failed',
            details: {
                userId,
                errorReason: err instanceof Error ? err.message : 'Unknown error'
            },
            userId
        })
        return serviceErrorHandler(err, 'service/user', 'Error removing user')
    } finally {
        await cache.unlock(lockKey)
    }
}

export const findUser = async (identifier: 'email' | 'username' | 'id', value: string) => {
    logger.debug('service/user', 'Finding user', { identifier, value })

    try {
        const findResult = await readUser(identifier, value)
        if (!findResult.status)
            return structuredReturn(false, findResult.code || 500, findResult.message || 'Failed to find user')

        // =================================================================
        // 如果你在Model里面加了新的敏感字段，请在这里补充，以防止泄露
        const keysToOmit = ['password'] as const satisfies readonly (keyof Prisma.UserModel)[]
        // =================================================================

        const safeUsrData = omitDeepKeys(findResult.data, keysToOmit)
        return structuredReturn(true, 200, 'User found successfully', safeUsrData)
    } catch (err) {
        return serviceErrorHandler(err, 'service/user', 'Error finding user')
    }
}
