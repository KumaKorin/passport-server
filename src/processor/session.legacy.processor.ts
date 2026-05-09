// 当前 processor 仅作为参考，后续将会彻底删除该 processor，相关逻辑迁移到 session.processor.ts 中，并且重构相关 service 以适配新的 processor 设计
import { AuditService } from '@service/audit.service'
import { findPlayer } from '@service/player.legacy.service'
import { generateSession, SessionData } from '@service/session.legacy.service'
import { findUser } from '@service/user.legacy.service'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

export const processSessionGeneration = async (identifier: 'email' | 'username' | 'player_uuid', value: string) => {
    logger.debug('processor/session', 'Processing session generation', { identifier, value })

    let isPrimary: boolean
    let userId: string
    let profile: SessionData['profile'] | undefined

    try {
        if (identifier === 'player_uuid') {
            const { status, code, message, data } = await findPlayer('uuid', value)
            if (!status || !data) {
                await AuditService.recordAudit({
                    action: 'session_generate_failed',
                    details: { identifier, value, reason: message || 'player_not_found' },
                    playerId: value
                })
                return structuredReturn(false, code || 404, message || 'Player not found')
            }
            isPrimary = data.isPrimary
            userId = data.userId
            profile = {
                profile_uuid: data.uuid,
                profile_name: data.playerName,
                profile_scope: [],
                is_primary: data.isPrimary
            }
        } else {
            const { status, code, message, data } = await findUser(identifier, value)
            if (!status || !data) {
                await AuditService.recordAudit({
                    action: 'session_generate_failed',
                    details: { identifier, value, reason: message || 'user_not_found' }
                })
                return structuredReturn(false, code || 404, message || 'User not found')
            }
            userId = data.id
            isPrimary = true
        }

        const generateResult = await generateSession(userId, isPrimary, profile)

        if (generateResult.status) {
            await AuditService.recordAudit({
                action: 'session_generate_success',
                details: { identifier, isPrimary },
                userId,
                playerId: profile?.profile_uuid
            })
        } else {
            await AuditService.recordAudit({
                action: 'session_generate_failed',
                details: { identifier, value, reason: generateResult.message || 'session_generate_failed' },
                userId,
                playerId: profile?.profile_uuid
            })
        }

        return generateResult
    } catch (err) {
        logger.debug('processor/session', 'Error processing session generation', err)
        await AuditService.recordAudit({
            action: 'session_generate_failed',
            details: { identifier, value, reason: (err as Error).message || 'unknown_error' }
        })
        return structuredReturn(false, 500, 'Error processing session generation')
    }
}
