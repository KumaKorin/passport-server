import { cache } from '@repo/cache.repo'
import { currentTimestamp, generateHex, structuredReturn } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'
import { createHmac } from 'crypto'

const appSecret = appConfig('SECRET', 'string') as string

export interface IntrospectTokenData {
    user_id: string
    profile: {
        profile_uuid: string
        profile_name: string
        profile_scope: string[]
    }

    is_primary: boolean
    is_rotate: boolean
    rotated_at: number | null
    create_at: number
    expire_at: number
    client_name: string
    need_rotate: boolean
}

export const generateIntrospectToken = async (
    userId: string,
    player: { uuid: string; playerName: string; isPrimary: boolean; scope: string[] },
    clientName: string
) => {
    logger.debug('service/introspect', 'Generating introspect token', { userId })

    try {
        const current = currentTimestamp()

        const structuredData: IntrospectTokenData = {
            user_id: userId,
            profile: {
                profile_uuid: player.uuid,
                profile_name: player.playerName,
                profile_scope: player.scope
            },
            is_primary: player.isPrimary,
            is_rotate: false,
            rotated_at: null,
            create_at: current,
            expire_at: current + 7 * 24 * 3600,
            client_name: clientName,
            need_rotate: false
        }

        for (let attempt = 0; attempt < 32; attempt++) {
            const { status, data: token } = await generateHex(64)
            if (!status) return structuredReturn(false, 500, 'Error generating introspect token')

            const structuredKey = `introspect:${token}`

            const insertResult = await cache.insertCache(
                structuredKey,
                structuredData,
                structuredData.expire_at - current,
                true
            )

            if (insertResult) return structuredReturn(true, 200, 'Introspect token generated successfully', token)
        }

        return structuredReturn(false, 500, 'Too many collisions')
    } catch (err) {
        logger.error('service/introspect', 'Error generating introspect token', err)
        return structuredReturn(false, 500, 'Error generating introspect token')
    }
}

export const findIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Reading introspect token', { token: token.slice(0, 8) + '....' })

    try {
        const tokenData = await cache.readCache<IntrospectTokenData>(`introspect:${token}`)
        if (!tokenData) return structuredReturn(false, 404, 'Introspect token not found')

        const current = currentTimestamp()
        if (current > tokenData.expire_at) return structuredReturn(false, 410, 'Introspect token has expired')

        let need_rotate = false
        if (tokenData.expire_at - current < 3 * 24 * 3600) need_rotate = true

        return structuredReturn(true, 200, 'Introspect token read successfully', { ...tokenData, need_rotate })
    } catch (err) {
        logger.error('service/introspect', 'Error reading introspect token', err)
        return structuredReturn(false, 500, 'Error reading introspect token')
    }
}

export const rotateIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Rotating introspect token', { token: token.slice(0, 8) + '....' })

    try {
        const tokenDataResult = await findIntrospectToken(token)
        if (!tokenDataResult.status || !tokenDataResult.data) {
            return structuredReturn(
                false,
                tokenDataResult.code || 500,
                tokenDataResult.message || 'Error rotating token'
            )
        }

        const tokenData = tokenDataResult.data

        if (tokenData.is_rotate)
            // Todo: 向用户发送警告邮件，提示其 Token 已被多次使用，当前浏览器环境可能存在安全风险
            return structuredReturn(false, 400, 'Token has already been rotated')

        const current = currentTimestamp()

        // 如果距离创建时间过去了4天(剩下3天)就进行轮换
        if (current - tokenData.create_at > 4 * 24 * 3600) {
            const updateTokenData = await cache.updateCache(
                `introspect:${token}`,
                { ...tokenData, is_rotate: true, rotated_at: current, expire_at: current + 5 * 60 },
                5 * 60
            )
            if (!updateTokenData) return structuredReturn(false, 500, 'Error rotating introspect token')
            const profileInfo = tokenData.profile
            const playerInfo = {
                uuid: profileInfo.profile_uuid,
                playerName: profileInfo.profile_name,
                isPrimary: tokenData.is_primary,
                scope: profileInfo.profile_scope
            }
            const generateNew = await generateIntrospectToken(tokenData.user_id, playerInfo, tokenData.client_name)
            if (!generateNew.status || !generateNew.data) {
                return structuredReturn(
                    false,
                    generateNew.code || 500,
                    generateNew.message || 'Error rotating introspect token'
                )
            }

            return structuredReturn(true, 200, 'Introspect token rotated successfully', generateNew.data)
        }
        return structuredReturn(false, 400, 'Token rotation conditions not met')
    } catch (err) {
        logger.error('service/introspect', 'Error rotating introspect token', err)
        return structuredReturn(false, 500, 'Error rotating introspect token')
    }
}

export const revokeIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Revoking introspect token', { token: token.slice(0, 8) + '....' })

    try {
        const deleteResult = await cache.removeCache(`introspect:${token}`)
        if (!deleteResult) {
            return structuredReturn(false, 404, 'Introspect token not found or already revoked')
        }
        return structuredReturn(true, 200, 'Introspect token revoked successfully')
    } catch (err) {
        logger.error('service/introspect', 'Error revoking introspect token', err)
        return structuredReturn(false, 500, 'Error revoking introspect token')
    }
}

export const calculateIntrospectHash = async (clientName: string, expires: number, introspectToken: string) => {
    const dataToHash = `${clientName}${expires}${introspectToken}`
    const hashResult = createHmac('sha256', appSecret).update(dataToHash).digest('hex')
    return hashResult
}

export const verifyIntrospectHash = async (
    clientName: string,
    expires: number,
    introspectToken: string,
    clientHash: string
) => {
    // 如果 hash 已被使用则拒绝
    let cacheResult = (await cache.readCache(`introspect:hash:${clientHash}`)) as string[]
    if (!cacheResult) {
        cacheResult = []
    }

    if (cacheResult.includes(introspectToken)) {
        return structuredReturn(false, 400, 'Hash already used')
    }

    const expectedHash = await calculateIntrospectHash(clientName, expires, introspectToken)
    if (expectedHash !== clientHash) return structuredReturn(false, 400, 'Hash verification failed')

    cacheResult.push(introspectToken)
    await cache.insertCache(`introspect:hash:${clientHash}`, cacheResult, 600, false)
    return structuredReturn(true, 200, 'Hash verified successfully')
}
