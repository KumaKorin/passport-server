import { cache } from '@repo/cache.repo'
import { generateHex, structuredReturn, currentTimestamp } from '@util/common.util'
import { logger } from '@util/logger.util'

interface IntrospectTokenData {
    user_id: string
    is_rotate: boolean
    rotated_at: number | null
    create_at: number
}

export const _generateIntrospectToken = async (userId: string) => {
    logger.debug('service/introspect', 'Generating introspect token', { userId })

    try {
        for (let attempt = 0; attempt < 32; attempt++) {
            const { status, data: token } = await generateHex(64)
            if (!status) return structuredReturn(false, 500, 'Error generating introspect token')

            const current = currentTimestamp()
            const insertResult = await cache.insertCache(
                `introspect_${token}`,
                { user_id: userId, is_rotate: false, rotated_at: null, create_at: current } as IntrospectTokenData,
                7 * 24 * 3600,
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

export const _readIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Reading introspect token', { token: token.slice(0, 8) + '....' })

    if (token.startsWith('introspect_')) {
        token = token.replace('introspect_', '')
    }

    try {
        const tokenData = await cache.readCache<IntrospectTokenData>(`introspect_${token}`)
        if (!tokenData) {
            return structuredReturn(false, 404, 'Introspect token not found')
        }
        return structuredReturn(true, 200, 'Introspect token read successfully', tokenData)
    } catch (err) {
        logger.error('service/introspect', 'Error reading introspect token', err)
        return structuredReturn(false, 500, 'Error reading introspect token')
    }
}

export const _rotateIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Rotating introspect token', { token: token.slice(0, 8) + '....' })

    if (token.startsWith('introspect_')) {
        token = token.replace('introspect_', '')
    }

    try {
        const tokenDataResult = await _readIntrospectToken(token)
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
                `introspect_${token}`,
                { ...tokenData, is_rotate: true, rotated_at: current },
                5 * 60
            )
            if (!updateTokenData) return structuredReturn(false, 500, 'Error rotating introspect token')

            const generateNew = await _generateIntrospectToken(tokenData.user_id)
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
