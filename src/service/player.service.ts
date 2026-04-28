import { insertPlayer } from '@repo/player.repo'
import { infoClient } from '@service/infoclient.service'
import { structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export const createPlayer = async (playerUUID: string, playerName: string) => {
    logger.debug('service/player', 'Creating player', { playerUUID, playerName })

    try {
        const getPlayerGroup = await infoClient.getPlayerGroup(playerUUID)
        if (!getPlayerGroup.status) {
            logger.warn('service/player', 'Failed to get player group from Info service', { playerUUID })
            return structuredReturn(false, 500, 'Failed to get player group from Info service')
        }

        const playerRole = getPlayerGroup.data || undefined

        const insertPlayerResult = await insertPlayer(playerUUID, playerName, playerRole)
        if (!insertPlayerResult.status) {
            logger.warn('service/player', 'Failed to insert player into database', { playerUUID, playerName })
            return structuredReturn(false, 500, 'Failed to insert player into database')
        }

        const player = insertPlayerResult.data?.player
        if (!player) return structuredReturn(false, 500, 'Failed to retrieve player data after insertion')

        return structuredReturn(true, 200, 'Player created successfully', { player })
    } catch (err) {
        return serviceErrorHandler(err, 'service/player', 'Error creating player')
    }
}
