import { AppActions } from '@passport-types/app.type'
import { insertApp, InsertAppParams, isProfileAuthorized, readApp, readAppList, updateApp } from '@repo/apps.repo'
import { cache } from '@repo/cache.repo'
import { generateHex, structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'
import { createHmac, timingSafeEqual } from 'crypto'

export const findAppSecret = async (appId: string) => {
    logger.debug('service/apps', 'getting app secret', { appId })
    try {
        const cached = await cache.readCache<string>(`app:${appId}:secret`)
        if (cached) return structuredReturn(true, 200, 'App secret retrieved successfully', cached)

        const dbResult = await readApp('id', appId)
        if (!dbResult.status || !dbResult.data) return structuredReturn(false, dbResult.code, dbResult.message)

        const cacheResult = await cache.insertCache(`app:${appId}:secret`, dbResult.data.secret, 30 * 60)
        if (!cacheResult) logger.error('service/apps', 'failed to cache app secret', { appId })

        return structuredReturn(true, 200, 'App secret retrieved successfully', dbResult.data.secret)
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error retrieving app secret')
    }
}

interface AppSignatureData {
    appId: string
    appNonce: string
    appAction: AppActions
    expiredAt: number
}

export const verifyAppSignature = async (data: AppSignatureData, signature: string) => {
    logger.debug('service/apps', 'verifying app signature', { appId: data.appId })

    if (data.expiredAt < Math.floor(Date.now() / 1000)) return structuredReturn(false, 400, 'Signature expired')

    try {
        const nonceCheckResult = await cache.readCache<boolean>(`app:${data.appId}:nonce:${data.appNonce}`)
        if (nonceCheckResult) return structuredReturn(false, 400, 'Nonce already used')

        const appSecretResult = await findAppSecret(data.appId)
        if (!appSecretResult.status || !appSecretResult.data)
            return structuredReturn(false, appSecretResult.code, appSecretResult.message)
        const appSecret = appSecretResult.data

        const stringPendingSignature = `${data.appId}:${data.appAction}:${data.appNonce}:${data.expiredAt}`
        const calcSignature = createHmac('sha256', appSecret).update(stringPendingSignature).digest('hex')

        // 使用 timingSafeEqual 进行安全比较，防止时序攻击
        const calcBuf = Buffer.from(calcSignature, 'hex')
        const recvBuf = Buffer.from(signature, 'hex')
        if (calcBuf.length !== recvBuf.length) return structuredReturn(false, 400, 'Invalid signature')
        const safetyCheck = timingSafeEqual(calcBuf, recvBuf)
        if (!safetyCheck) return structuredReturn(false, 400, 'Invalid signature')

        const cacheNonceResult = await cache.insertCache(
            `app:${data.appId}:nonce:${data.appNonce}`,
            'used',
            data.expiredAt - Math.floor(Date.now() / 1000) + 60
        )

        if (!cacheNonceResult)
            logger.error('service/apps', 'failed to cache nonce after signature verification', {
                appId: data.appId,
                appNonce: data.appNonce
            })

        return structuredReturn(true, 200, 'Signature verified successfully')
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error verifying app signature')
    }
}

export const createApp = async (
    appName: string,
    appDescription: string,
    appURL: string,
    appIconURL?: string,
    createdByUserId?: string
) => {
    logger.debug('service/apps', 'creating app', { appName, createdByUserId })
    const lockKey = `app:${appName}:lock:creating`
    try {
        const lockResult = await cache.lock(lockKey, 30)
        if (!lockResult)
            return structuredReturn(
                false,
                429,
                'Another app with the same name is being created. Please try again later.'
            )

        const secretKeyResult = generateHex(64)
        if (!secretKeyResult.status || !secretKeyResult.data) {
            logger.error('repo/apps', 'Error generating secret key', { error: secretKeyResult })
            return structuredReturn(false, 500, 'Error generating secret key')
        }

        const dataToInsert = {
            appName: appName,
            appDescription: appDescription,
            appURL: appURL,
            secret: secretKeyResult.data,
            appIconURL: appIconURL || '',
            createdByUserId: createdByUserId
        } satisfies InsertAppParams

        const insertResult = await insertApp(dataToInsert)
        if (!insertResult.status) return structuredReturn(false, insertResult.code, insertResult.message)

        return structuredReturn(true, 200, 'App created successfully', {
            appId: insertResult.data?.id,
            secret: secretKeyResult.data
        })
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error creating app')
    } finally {
        await cache.unlock(lockKey)
    }
}

export const findApp = async (identifier: 'id' | 'name', value: string) => {
    logger.debug('service/apps', 'reading app', { identifier, value })
    try {
        const result = await readApp(identifier, value)
        if (!result.status) return structuredReturn(false, result.code, result.message)

        return structuredReturn(true, 200, 'App retrieved successfully', result.data)
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error reading app')
    }
}

export const findAppList = async (offset: number = 0, limit: number = 10) => {
    logger.debug('service/apps', 'reading app list', { offset, limit })
    try {
        if (limit > 100) return structuredReturn(false, 400, 'Limit cannot exceed 100')

        const result = await readAppList(offset, limit)
        if (!result.status) return structuredReturn(false, result.code, result.message)

        return structuredReturn(true, 200, 'App list retrieved successfully', result.data)
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error reading app list')
    }
}

interface UpdateAppBasicInfoParams {
    appName?: string
    appDescription?: string
    appURL?: string
    appIconURL?: string
}

export const updateAppBasicInfo = async (appId: string, updateData: Partial<UpdateAppBasicInfoParams>) => {
    logger.debug('service/apps', 'updating app basic info', { appId })
    try {
        const appResult = await readApp('id', appId)
        if (!appResult.status || !appResult.data) return structuredReturn(false, appResult.code, appResult.message)

        const updateResult = await updateApp(appId, updateData)

        if (!updateResult.status) {
            logger.error('service/apps', 'failed to update app basic info', { appId })
            return structuredReturn(false, 500, 'Failed to update app basic info')
        }

        return structuredReturn(true, 200, 'App basic info updated successfully')
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error updating app basic info')
    }
}

export const transferAppOwnership = async (appId: string, newOwnerUserId: string) => {
    logger.debug('service/apps', 'transferring app ownership', { appId, newOwnerUserId })
    try {
        const appResult = await readApp('id', appId)
        if (!appResult.status || !appResult.data) return structuredReturn(false, appResult.code, appResult.message)

        const updateResult = await updateApp(appId, { createdByUserId: newOwnerUserId })
        if (!updateResult.status) {
            logger.error('service/apps', 'failed to transfer app ownership', { appId, newOwnerUserId })
            return structuredReturn(false, 500, 'Failed to transfer app ownership')
        }

        return structuredReturn(true, 200, 'App ownership transferred successfully')
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error transferring app ownership')
    }
}

// TODO：实现 ROTATE 函数，允许重置 SECRET、 实现 App Scope 功能，可以设置一些 Set 去预定义某些能力，例如 profile:read、audit:read 等等。

export const rotateAppSecret = async (appId: string) => {
    logger.debug('service/apps', 'rotating app secret', { appId })
    try {
        const appResult = await readApp('id', appId)
        if (!appResult.status || !appResult.data) return structuredReturn(false, appResult.code, appResult.message)

        const secretKeyResult = generateHex(64)
        if (!secretKeyResult.status || !secretKeyResult.data) {
            logger.error('repo/apps', 'Error generating new secret key', { error: secretKeyResult })
            return structuredReturn(false, 500, 'Error generating new secret key')
        }

        const updateResult = await updateApp(appId, { secret: secretKeyResult.data })
        if (!updateResult.status) {
            logger.error('service/apps', 'failed to rotate app secret', { appId })
            return structuredReturn(false, 500, 'Failed to rotate app secret')
        }

        const cacheDeleteResult = await cache.removeCache(`app:${appId}:secret`)
        if (!cacheDeleteResult)
            logger.error('service/apps', 'failed to delete app secret cache after rotation', { appId })

        return structuredReturn(true, 200, 'App secret rotated successfully', {
            appId,
            newSecret: secretKeyResult.data
        })
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error rotating app secret')
    }
}

export const isProfileAuthorizedThisApp = async (profileId: string, appId: string) => {
    logger.debug('service/apps', 'checking if profile is authorized for app', { profileId, appId })

    try {
        const profileAuthorizedResult = await isProfileAuthorized(profileId, appId)
        return profileAuthorizedResult
    } catch (error) {
        return serviceErrorHandler(error, 'service/apps', 'Error checking profile authorization for app')
    }
}
