import { cache } from '@repo/cache.repo'
import { countPlayersByUserId } from '@repo/player.repo'
import { AuditService } from '@service/audit.service'
import { SessionData } from '@service/session.service'
import { currentTimestamp, generateHex, isJSON, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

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

            const structuredKey = `introspect_${token}`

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

export const rotateIntrospectToken = async (token: string) => {
    logger.debug('service/introspect', 'Rotating introspect token', { token: token.slice(0, 8) + '....' })

    if (token.startsWith('introspect_')) {
        token = token.replace('introspect_', '')
    }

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
                `introspect_${token}`,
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

export const generateIntrospectUsingSession = async (sessionToken: string, clientName: string) => {
    logger.debug('service/introspect', 'Generating introspect token using session', {
        sessionToken: sessionToken.slice(0, 8) + '....',
        clientName
    })

    if (!sessionToken.startsWith('session_')) sessionToken = `session_${sessionToken}`

    try {
        const sessionData = await cache.readCache(sessionToken)

        const { status, data: rawJSON } = await isJSON(sessionData || '')
        if (!status || !rawJSON) return structuredReturn(false, 400, 'Invalid session data')

        const { user_id, is_primary, profile } = rawJSON as SessionData
        const { data: playerCount } = await countPlayersByUserId(user_id)

        // 如果该用户没有任何角色，则无法生成 Introspect Token
        if (!playerCount || playerCount < 1) return structuredReturn(false, 404, 'No players found for this user')

        // 非主要 Session 必须提供角色信息
        if (!is_primary && !profile)
            return structuredReturn(false, 400, 'Profile ID is required for non-primary sessions')

        // 如果是主要Session，且该用户仅有一个角色，则直接生成 Introspect Token
        if (is_primary && playerCount === 1) {
            const introspectResult = await generateIntrospectToken(
                user_id,
                {
                    uuid: profile ? profile.profile_uuid : '',
                    playerName: profile ? profile.profile_name : '',
                    isPrimary: true,
                    scope: profile ? profile.profile_scope : []
                },
                clientName
            )
            if (!introspectResult.status || !introspectResult.data)
                return structuredReturn(false, 500, 'Error generating introspect token')

            AuditService.recordAudit({
                action: 'generate_introspect_token',
                details: {
                    user_id,
                    is_primary,
                    profile,
                    client_name: clientName,
                    method: 'session_token'
                }
            })
            return structuredReturn(
                true,
                200,
                'Introspect token generated successfully for primary session',
                introspectResult.data
            )
        }

        // 非主要 Session，且提供了角色信息，则生成对应角色的 Introspect Token
        if (!is_primary && profile) {
            const introspectResult = await generateIntrospectToken(
                user_id,
                {
                    uuid: profile.profile_uuid,
                    playerName: profile.profile_name,
                    isPrimary: false,
                    scope: profile.profile_scope
                },
                clientName
            )
            if (!introspectResult.status || !introspectResult.data)
                return structuredReturn(false, 500, 'Error generating introspect token')

            AuditService.recordAudit({
                action: 'generate_introspect_token',
                details: {
                    user_id,
                    is_primary,
                    profile,
                    client_name: clientName,
                    method: 'session_token'
                }
            })
            return structuredReturn(
                true,
                200,
                'Introspect token generated successfully for non-primary session',
                introspectResult.data
            )
        }

        // 如果代码执行至此，说明Session 必然是主要 Session，且该用户拥有多个角色，但没有提供角色信息，跳转至 Select 界面
        return structuredReturn(false, 300, 'Multiple players found, profile selection required', { select: true })
    } catch (err) {
        logger.error('service/introspect', 'Error generating introspect token using session', err)
        return structuredReturn(false, 500, 'Error generating introspect token using session')
    }
}
