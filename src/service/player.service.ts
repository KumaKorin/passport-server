import { Player } from '@generated/prisma/client'
import { runInTransaction } from '@repo/index.repo'
import { readPlayerByName, readPlayersByUserId } from '@repo/player.legacy.repo'
import { insertPlayer, readPlayer, updatePlayer } from '@repo/player.repo'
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

export const findPlayer = async (identifier: 'id' | 'uuid', value: string) => {
    logger.debug('service/player', 'Finding player', { identifier, value })

    try {
        const readPlayerResult = await readPlayer(identifier, value)
        if (!readPlayerResult.status) {
            logger.warn('service/player', 'Failed to find player in database', { identifier, value })
            return structuredReturn(false, 404, 'Player not found')
        }

        const player = readPlayerResult.data?.player
        if (!player) return structuredReturn(false, 404, 'Player not found')

        return structuredReturn(true, 200, 'Player found', { player })
    } catch (err) {
        return serviceErrorHandler(err, 'service/player', 'Error finding player')
    }
}

// TODO: 未完成的逻辑，等待后续开发
export const syncPlayerNameWithMojang = async (userId: string) => {
    logger.debug('service/player', 'Syncing player name with Mojang', { userId })

    try {
        const readPlayerResult = await readPlayersByUserId(userId)
        if (!readPlayerResult.status || !readPlayerResult.data)
            return structuredReturn(false, 500, readPlayerResult.message || 'Failed to read players by user ID')

        const players = readPlayerResult.data
    } catch (err) {
        return serviceErrorHandler(err, 'service/player', 'Error syncing player name with Mojang')
    }
}

export const checkDuplicatePlayerName = async (playerName: string) => {
    logger.debug('service/player', 'Checking duplicate player name', { playerName })
    try {
        const readPlayerResult = await readPlayerByName(playerName)
        if (!readPlayerResult.status || !readPlayerResult.data)
            return structuredReturn(
                false,
                readPlayerResult.code || 500,
                readPlayerResult.message || 'Failed to check duplicate player name'
            )

        const players = readPlayerResult.data
        if (players.length === 0) return structuredReturn(true, 200, 'Player Name is not found', { duplicate: false })

        if (players.length > 1) {
            const fixResult = await fixDuplicatePlayerName(players)
            if (!fixResult.status) {
                return structuredReturn(
                    false,
                    fixResult.code || 500,
                    fixResult.message || 'Failed to fix duplicate player names'
                )
            }

            return structuredReturn(true, 200, 'Player Name is duplicate, fix successful', { duplicate: true })
        }

        return structuredReturn(true, 200, 'Player Name is not duplicate', { duplicate: false })
    } catch (err) {
        return serviceErrorHandler(err, 'service/player', 'Error checking duplicate player name')
    }
}

export const fixDuplicatePlayerName = async (players: Player[]) => {
    logger.debug('service/player', 'Fixing duplicate player name', { players })

    if (players.length <= 1) return structuredReturn(false, 400, 'No duplicate player names to fix')
    let playerPendingToUpdate: { uuid: string; correctName: string }[] = []

    try {
        const checkNameResults = await checkPlayerNameFromMojang({ playerArray: players })
        if (!checkNameResults.status || !checkNameResults.data)
            return structuredReturn(
                false,
                checkNameResults.code || 500,
                checkNameResults.message || 'Failed to check player names from Mojang'
            )

        if (playerPendingToUpdate.length === 0)
            return structuredReturn(true, 200, 'No duplicate player names found to fix')

        await runInTransaction(async () => {
            for (const player of playerPendingToUpdate) {
                const updateResult = await updatePlayer('uuid', player.uuid, { playerName: player.correctName })
                if (!updateResult.status)
                    throw new Error(updateResult.message || `Failed to update player with id ${player.uuid}`)
            }
        })

        return structuredReturn(true, 200, 'Duplicate player names fixed successfully', {
            updatedPlayers: playerPendingToUpdate
        })
    } catch (err) {
        return serviceErrorHandler(err, 'service/player', 'Error fixing duplicate player name')
    }
}
