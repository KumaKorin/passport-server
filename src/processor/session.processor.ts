import { findPlayer } from '@service/player.service'
import { generateSession, SessionData } from '@service/session.service'
import { findUser } from '@service/user.service'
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
            if (!status || !data) return structuredReturn(false, code || 404, message || 'Player not found')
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
            if (!status || !data) return structuredReturn(false, code || 404, message || 'User not found')
            userId = data.id
            isPrimary = true
        }

        const generateResult = generateSession(userId, isPrimary, profile)
        return generateResult
    } catch (err) {
        logger.debug('processor/session', 'Error processing session generation', err)
        return structuredReturn(false, 500, 'Error processing session generation')
    }
}
