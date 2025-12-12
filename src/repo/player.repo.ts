import { db } from '@repo/index.repo'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { Prisma } from 'generated/prisma/browser'

export const insertPlayer = async (playerUUID: string, playerName: string, userId: string) => {
    logger.debug('repo/player', 'Inserting player', { playerUUID, playerName, userId })

    try {
        const player = await db.player.create({
            data: {
                uuid: playerUUID,
                playerName: playerName,
                userId: userId
            }
        })

        if (!player) {
            logger.error('repo/player', 'Error inserting player', { playerUUID, playerName, userId })
            return structuredReturn(false, 500, 'Player insertion failed')
        }

        return structuredReturn(true, 200, 'Player inserted successfully', player)
    } catch (error) {
        logger.error('repo/player', 'Error inserting player', error)
        return structuredReturn(false, 500, 'Error inserting player', error as string | object)
    }
}

export const readPlayer = async (identifier: 'playerName' | 'uuid', value: string | number) => {
    logger.debug('repo/player', 'Reading player', { identifier, value })

    const whereField = { [identifier]: value } as unknown as Prisma.PlayerWhereUniqueInput
    try {
        const player = await db.player.findFirst({
            where: {
                ...whereField
            }
        })
        if (!player) return structuredReturn(false, 404, 'Player not found')

        return structuredReturn(true, 200, 'Player found successfully', player)
    } catch (error) {
        logger.error('repo/player', 'Error reading player', error)
        return structuredReturn(false, 500, 'Error reading player', error as string | object)
    }
}

export const readPlayersByUserId = async (userId: string) => {
    logger.debug('repo/player', 'Reading players by userId', { userId })

    try {
        const players = await db.player.findMany({
            where: {
                userId: userId
            }
        })
        if (!players || players.length === 0) return structuredReturn(false, 404, 'No players found for this userId')

        return structuredReturn(true, 200, 'Players found successfully', players)
    } catch (error) {
        logger.error('repo/player', 'Error reading players by userId', error)
        return structuredReturn(false, 500, 'Error reading players by userId', error as string | object)
    }
}
