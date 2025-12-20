import { insertPlayer, readPlayerList, readPlayersByUserId, updatePlayer } from '@repo/player.repo'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { Player } from 'generated/prisma/client'

export const createPlayerWithUser = async (playerUUID: string, playerName: string, userId: string) => {
    logger.debug('service/player', 'Creating player service')
    try {
        const insertResult = await insertPlayer(playerUUID, playerName, userId)
        if (!insertResult.status || !insertResult.data)
            return structuredReturn(false, insertResult.code || 500, insertResult.message || 'Internal error')

        return structuredReturn(true, 200, 'Player created successfully', insertResult.data)
    } catch (err) {
        logger.error('service/player', 'Error creating player service', err)
        return structuredReturn(false, 500, 'Error creating player service')
    }
}

export const editPlayerRole = async (playerUUID: string, newRole: Player['role']) => {
    logger.debug('service/player', 'Changing player role', { playerUUID, newRole })
    try {
        const updatedPlayer = await updatePlayer('uuid', playerUUID, { role: newRole })

        if (!updatedPlayer) return structuredReturn(false, 500, 'Failed to update player role')

        return structuredReturn(true, 200, 'Player role updated successfully', updatedPlayer)
    } catch (err) {
        logger.error('service/player', 'Error changing player role', err)
        return structuredReturn(false, 500, 'Error changing player role')
    }
}

export const findPlayerList = async (offset: number = 0, limit: number = 10) => {
    logger.debug('service/player', 'Finding player list', { offset, limit })
    try {
        const playerListResult = await readPlayerList(offset, limit)
        if (!playerListResult.status)
            return structuredReturn(false, playerListResult.code || 500, playerListResult.message || 'Internal error')

        return structuredReturn(true, 200, 'Player list retrieved successfully', playerListResult.data)
    } catch (err) {
        logger.error('service/player', 'Error finding player list', err)
        return structuredReturn(false, 500, 'Error finding player list')
    }
}

export const findPlayerByUser = async (userId: string) => {
    logger.debug('service/player', 'Finding player by user ID', { userId })
    try {
        const findResult = await readPlayersByUserId(userId)

        if (!findResult.status && !findResult.data)
            return structuredReturn(false, 404, 'Player not found for the given user ID')

        return structuredReturn(true, 200, 'Player retrieved successfully', findResult.data)
    } catch (err) {
        logger.error('service/player', 'Error finding player by user ID', err)
        return structuredReturn(false, 500, 'Error finding player by user ID')
    }
}
