import { cache } from '@repo/cache.repo'
import { isUserExist } from '@repo/user.repo'
import { findUser } from '@service/user.service'
import { currentTimestamp, generateHex, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

interface IntrospectTokenData {
    user_id: string
    is_rotate: boolean
    rotated_at: number | null
    create_at: number
    expire_at: number
}

const generateIntrospectToken = async (userId: string) => {
    logger.debug('service/introspect', 'Generating introspect token', { userId })

    try {
        for (let attempt = 0; attempt < 32; attempt++) {
            const { status, data: token } = await generateHex(64)
            if (!status) return structuredReturn(false, 500, 'Error generating introspect token')

            const current = currentTimestamp()

            const structuredKey = `introspect_${token}`
            const structuredData: IntrospectTokenData = {
                user_id: userId,
                is_rotate: false,
                rotated_at: null,
                create_at: current,
                expire_at: current + 7 * 24 * 3600
            }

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

const readIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Reading introspect token', { token: token.slice(0, 8) + '....' })

    if (token.startsWith('introspect_')) token = token.replace('introspect_', '')

    try {
        const tokenData = await cache.readCache<IntrospectTokenData>(`introspect_${token}`)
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

const rotateIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Rotating introspect token', { token: token.slice(0, 8) + '....' })

    if (token.startsWith('introspect_')) {
        token = token.replace('introspect_', '')
    }

    try {
        const tokenDataResult = await readIntrospectToken(token)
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

            const generateNew = await generateIntrospectToken(tokenData.user_id)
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

const revokeIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Revoking introspect token', { token: token.slice(0, 8) + '....' })

    if (token.startsWith('introspect_')) {
        token = token.replace('introspect_', '')
    }

    try {
        const deleteResult = await cache.removeCache(`introspect_${token}`)
        if (!deleteResult) {
            return structuredReturn(false, 404, 'Introspect token not found or already revoked')
        }
        return structuredReturn(true, 200, 'Introspect token revoked successfully')
    } catch (err) {
        logger.error('service/introspect', 'Error revoking introspect token', err)
        return structuredReturn(false, 500, 'Error revoking introspect token')
    }
}

// =================================================================================================
// introspect processors
// =================================================================================================

export const processIntrospectTokenGeneration = async (identifier: 'id' | 'username' | 'email', value: string) => {
    if (identifier !== 'id') {
        const { status, code, message, data } = await findUser(identifier, value)

        if (!status || !data) return structuredReturn(false, code || 404, message || 'User not found')
        value = data.id
    }
    const userExist = await isUserExist('id', value)
    if (!userExist.status) return structuredReturn(false, 404, 'User not found')

    const generateResult = await generateIntrospectToken(value)
    const structuredData = generateResult.data ? generateResult.data : null

    return structuredReturn(generateResult.status, generateResult.code, generateResult.message, structuredData)
}

export const processIntrospectTokenReading = async (token: string) => {
    const readResult = await readIntrospectToken(token)
    if (!readResult.status || !readResult.data?.user_id || !readResult.data)
        return structuredReturn(false, readResult.code || 500, readResult.message || 'Internal error')

    const { need_rotate } = readResult.data

    const uid = readResult.data.user_id
    const userInfo = await findUser('id', uid)
    if (!userInfo.status || !userInfo.data)
        return structuredReturn(false, userInfo.code || 500, userInfo.message || 'Internal error')

    return structuredReturn(true, 200, 'Introspect token read successfully', {
        user: userInfo.data,
        need_rotate
    })
}

export const processIntrospectTokenRotation = async (token: string) => {
    const rotateResult = await rotateIntrospectToken(token)
    return rotateResult
}

export const processIntrospectTokenRevocation = async (token: string) => {
    const revokeResult = await revokeIntrospectToken(token)
    return revokeResult
}
