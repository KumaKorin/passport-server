import { Pairwise } from '@generated/prisma/browser'
import { readApp } from '@repo/apps.repo'
import { cache } from '@repo/cache.repo'
import { deletePairwise, insertPairwise, readMailMaskedPairwise, readPairwiseByProfile } from '@repo/pairwise.repo'
import { readProfileWithUser } from '@repo/profile.repo'
import { generateHex, structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

interface mailMaskPairwiseCacheData {
    profileId: string
    appId: string
    realEmail?: string
    allowedDomains?: string[]
}

const cacheKeys = {
    pairwiseIdentifier: (profileId: string, appId: string) => `pairwise:${profileId}:${appId}`,
    mailMaskPairwise: (mailMask: string) => `pairwise:mailMask:${mailMask}`
}

export const createPairwiseIdentifier = async (profileId: string, appId: string) => {
    logger.debug('service/pairwise', 'Creating pairwise identifier', { appId, profileId })

    const lockKey = `app:${appId}:profile:${profileId}:pairwise:lock:creating`

    try {
        const LockOperation = await cache.lock(lockKey, 60)
        if (!LockOperation)
            return structuredReturn(
                false,
                429,
                'Too many pairwise identifier creation attempts, please try again later'
            )

        const checkIfExistResult = await readPairwiseByProfile(profileId, appId)
        if (checkIfExistResult.status && checkIfExistResult.code !== 404)
            return structuredReturn(false, checkIfExistResult.code, checkIfExistResult.message)
        const readAppResult = await readApp('id', appId)
        if (!readAppResult.status || !readAppResult.data)
            return structuredReturn(false, readAppResult.code || 400, readAppResult.message || 'App not found')

        const needMask = readAppResult.data.options.pairwise?.mail_mask || true

        if (!needMask) {
            const pairwiseResult = await insertPairwise(profileId, appId)
            if (!pairwiseResult.status) return structuredReturn(false, pairwiseResult.code, pairwiseResult.message)

            // 写入缓存
            cache.insertCache(cacheKeys.pairwiseIdentifier(profileId, appId), pairwiseResult.data as Pairwise, 30 * 60)

            return structuredReturn(true, 200, 'Pairwise identifier created successfully', pairwiseResult.data)
        }

        if (needMask) {
            // 生成一个唯一的 mailMask，重试多次以避免潜在的冲突（虽然概率很低，但为了数据完整性需要处理这种情况）
            for (let attempt = 0; attempt < 32; attempt++) {
                const generateResult = generateHex(12)
                if (!generateResult.status || !generateResult.data)
                    return structuredReturn(false, 500, 'Error generating mail mask for pairwise identifier')

                const createResult = await insertPairwise(profileId, appId, generateResult.data)

                if (createResult.status) {
                    // 写入缓存
                    cache.insertCache(
                        cacheKeys.pairwiseIdentifier(profileId, appId),
                        createResult.data as Pairwise,
                        30 * 60
                    )

                    return structuredReturn(true, 200, 'Pairwise identifier created successfully', createResult.data)
                }

                // 如果不是唯一约束冲突导致的失败，直接返回错误；如果是唯一约束冲突但最终成功创建，则返回成功；如果是唯一约束冲突但未成功创建，则继续重试
                if (createResult.code !== 409) return structuredReturn(false, createResult.code, createResult.message)
            }
            logger.error(
                'service/pairwise',
                'Failed to create pairwise identifier with unique mail mask after multiple attempts',
                { appId, profileId }
            )
        }

        return structuredReturn(
            false,
            500,
            'Failed to create pairwise identifier with unique mail mask, please try again'
        )
    } catch (error) {
        return serviceErrorHandler(error, 'service/pairwise', 'Error creating pairwise identifier')
    } finally {
        await cache.unlock(lockKey)
    }
}

export const findPairwiseIdentifier = async (profileId: string, appId: string) => {
    logger.debug('service/pairwise', 'Finding pairwise identifier', { appId, profileId })

    try {
        // 从 cache 寻找
        const cacheKey = cacheKeys.pairwiseIdentifier(profileId, appId)
        const cacheResult = await cache.readCache<Pairwise>(cacheKey)
        if (cacheResult) return structuredReturn(true, 200, 'Pairwise identifier found in cache', cacheResult)

        // 如果没有 就从数据库寻找
        const findResult = await readPairwiseByProfile(profileId, appId)
        if (!findResult.status) return structuredReturn(false, findResult.code, findResult.message)
        // 如果 App 开启了 Pairwise 但是没有找到，说明可能 之前没有开启 Pairwise 所以尝试生成一个新的 Pairwise Identifier
        cache.insertCache(cacheKey, findResult.data as Pairwise, 30 * 60)

        return structuredReturn(true, 200, 'Pairwise identifier found successfully', findResult.data)
    } catch (error) {
        return serviceErrorHandler(error, 'service/pairwise', 'Error finding pairwise identifier')
    }
}

export const deletePairwiseIdentifier = async (pairwiseId: string) => {
    logger.debug('service/pairwise', 'Deleting pairwise identifier', { pairwiseId })

    try {
        const deleteResult = await deletePairwise(pairwiseId)
        if (!deleteResult.status) return structuredReturn(false, deleteResult.code, deleteResult.message)

        // 删除相关 cache
        const pairwiseData = deleteResult.data as Pairwise
        await cache.removeCache(cacheKeys.pairwiseIdentifier(pairwiseData.profileId, pairwiseData.appId))

        // 同时清理 mailMask 相关缓存
        if (pairwiseData.mailMask) {
            await cache.removeCache(cacheKeys.mailMaskPairwise(pairwiseData.mailMask))
        }

        return structuredReturn(true, 200, 'Pairwise identifier deleted successfully', deleteResult.data)
    } catch (error) {
        return serviceErrorHandler(error, 'service/pairwise', 'Error deleting pairwise identifier')
    }
}

export const findRealEmailByMailMask = async (mailMask: string) => {
    logger.debug('service/pairwise', 'Finding real email by mail mask', { mailMask })

    try {
        // 先查缓存
        const cacheKey = cacheKeys.mailMaskPairwise(mailMask)
        const cacheResult = await cache.readCache<mailMaskPairwiseCacheData>(cacheKey)
        if (cacheResult) return structuredReturn(true, 200, 'Real email found in cache', cacheResult)

        // 查找 pairwise 记录
        const findPairwiseResult = await readMailMaskedPairwise(mailMask)
        if (!findPairwiseResult.status || !findPairwiseResult.data)
            return structuredReturn(false, findPairwiseResult.code, findPairwiseResult.message)

        // 获取真实邮箱
        const profileData = await readProfileWithUser(findPairwiseResult.data.profileId)
        if (!profileData.status || !profileData.data || !profileData.data.user?.email)
            return structuredReturn(false, profileData.code, profileData.message)

        // 获取 app 的 allowed domains
        const findAppResult = await readApp('id', findPairwiseResult.data.appId)
        if (!findAppResult.status || !findAppResult.data)
            return structuredReturn(false, findAppResult.code, findAppResult.message)

        const result: mailMaskPairwiseCacheData = {
            profileId: findPairwiseResult.data.profileId,
            appId: findPairwiseResult.data.appId,
            realEmail: profileData.data.user.email,
            allowedDomains: findAppResult.data.options.smtp_domains
        }

        // 写入缓存
        cache.insertCache(cacheKey, result, 30 * 60)

        return structuredReturn(true, 200, 'Real email found successfully', result)
    } catch (error) {
        return serviceErrorHandler(error, 'service/pairwise', 'Error finding real email by mail mask')
    }
}

/**
 * 确保某 Profile 在某 App 下有可用的 Pairwise Identifier
 * - 如果 App 未开启 Pairwise，返回 undefined
 * - 如果已存在，返回现有的
 * - 如果不存在，自动创建一个新的
 */
export const ensurePairwiseIdentifier = async (profileId: string, appId: string) => {
    logger.debug('service/pairwise', 'Ensuring pairwise identifier exists', { appId, profileId })

    try {
        const cacheKey = cacheKeys.pairwiseIdentifier(profileId, appId)
        const cacheResult = await cache.readCache<Pairwise>(cacheKey)
        if (cacheResult) return structuredReturn(true, 200, 'Pairwise identifier found in cache', cacheResult)

        const readAppResult = await readApp('id', appId)
        if (!readAppResult.status || !readAppResult.data)
            return structuredReturn(false, readAppResult.code || 400, readAppResult.message || 'App not found')

        if (!readAppResult.data.options.pairwise?.enabled)
            return structuredReturn(true, 200, 'Pairwise not enabled for this app', undefined)

        // Pairwise 已开启，尝试查找或创建
        const findResult = await findPairwiseIdentifier(profileId, appId)
        if (findResult.status && findResult.data) return findResult

        // 未找到记录，自动创建
        const createResult = await createPairwiseIdentifier(profileId, appId)
        if (!createResult.status || !createResult.data)
            return structuredReturn(
                false,
                createResult.code || 500,
                createResult.message || 'Failed to create pairwise identifier for profile'
            )

        return createResult
    } catch (error) {
        return serviceErrorHandler(error, 'service/pairwise', 'Error ensuring pairwise identifier')
    }
}
