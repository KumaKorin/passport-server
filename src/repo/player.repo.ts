import { Prisma } from '@generated/prisma/browser'
import { db } from '@repo/index.repo'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

export const insertPlayer = async (playerUUID: string, playerName: string, userId: string, isPrimary?: boolean) => {
    logger.debug('repo/player', 'Inserting player', { playerUUID, playerName, userId, isPrimary })

    try {
        const player = await db.player.create({
            data: {
                uuid: playerUUID,
                playerName: playerName,
                userId: userId,
                isPrimary: isPrimary
            }
        })

        if (!player) {
            logger.error('repo/player', 'Error inserting player', { playerUUID, playerName, userId })
            return structuredReturn(false, 500, 'Player insertion failed')
        }

        return structuredReturn(true, 200, 'Player inserted successfully', player)
    } catch (error) {
        logger.error('repo/player', 'Error inserting player', error)
        return structuredReturn(false, 500, 'Error inserting player')
    }
}

export const readPlayer = async (identifier: 'playerName' | 'uuid', value: string | number) => {
    logger.debug('repo/player', 'Reading player', { identifier, value })

    const whereField = { [identifier]: value, deletedAt: null } as unknown as Prisma.PlayerWhereUniqueInput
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
        return structuredReturn(false, 500, 'Error reading player')
    }
}

export const readPlayerByName = async (playerName: string) => {
    logger.debug('repo/player', 'Reading Player by Name', { playerName })
    try {
        const player = await db.player.findMany({
            where: {
                playerName: playerName
            }
        })
        if (!player) return structuredReturn(false, 404, 'Player not found')

        return structuredReturn(true, 200, 'Player found successfully', player)
    } catch (err) {
        logger.error('repo/player', 'Error when reading player by name', err)
        return structuredReturn(false, 500, 'Error when reading player by name')
    }
}

export const readPlayerList = async (offset: number = 0, limit: number = 10) => {
    logger.debug('repo/player', 'Reading Player List', { offset, limit })
    try {
        const players = await db.player.findMany({
            skip: offset,
            take: limit,
            include: {
                user: {
                    select: {
                        id: true,
                        displayName: true
                    }
                }
            }
        })
        if (players.length < 1) return structuredReturn(true, 200, 'Empty Users', null)

        return structuredReturn(true, 200, 'Successfully read user list', players)
    } catch (err) {
        logger.error('repo/player', 'Error when reading player list', err)
        return structuredReturn(false, 500, 'Error when reading player list')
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
        return structuredReturn(false, 500, 'Error reading players by userId')
    }
}

export const countPlayersByUserId = async (userId: string) => {
    logger.debug('repo/player', 'Counting players by userId', { userId })

    try {
        const count = await db.player.count({
            where: {
                userId: userId
            }
        })
        return structuredReturn(true, 200, 'Player count retrieved successfully', count)
    } catch (error) {
        logger.error('repo/player', 'Error counting players by userId', error)
        return structuredReturn(false, 500, 'Error counting players by userId')
    }
}

export const updatePlayer = async (
    identifier: 'playerName' | 'uuid',
    value: string | number,
    data: Partial<Prisma.PlayerUpdateInput>
) => {
    logger.debug('repo/player', 'Updating player', { identifier, value, data })

    if (!data || Object.keys(data).length === 0) return structuredReturn(false, 400, 'No data provided for update')

    const whereField = { [identifier]: value } as unknown as Prisma.PlayerWhereUniqueInput

    try {
        await db.player.update({
            where: {
                ...whereField
            },
            data: {
                ...data
            }
        })
        return structuredReturn(true, 200, 'Player updated successfully')
    } catch (error) {
        logger.error('repo/player', 'Error updating player', error)
        return structuredReturn(false, 500, 'Error updating player')
    }
}

export const isPlayerBound = async (playerUUID: string) => {
    logger.debug('repo/player', 'Checking if player is bound', { playerUUID })

    const readResult = await readPlayer('uuid', playerUUID)

    // 如果返回状态为 true 且找到了玩家，说明已经绑定
    if (readResult.status && readResult.data?.userId) {
        return structuredReturn(true, 200, 'Player is bound', true)
    }

    // 如果没找到（404）表示还没有创建记录 => 所以肯定没绑定
    if (!readResult.status && readResult.code === 404) {
        return structuredReturn(true, 200, 'Player is not bound', false)
    }

    // 如果其他错误导致读取失败
    return structuredReturn(false, 500, 'Error checking if player is bound')
}

export const readPlayerEmail = async (playerUUID: string) => {
    logger.debug('repo/player', 'Reading player email by player UUID', { playerUUID })
    try {
        const findResult = await db.player.findUnique({
            where: { uuid: playerUUID },
            select: {
                user: {
                    select: {
                        email: true
                    }
                }
            }
        })
        if (!findResult || !findResult.user) return structuredReturn(false, 404, 'Player or user not found')

        return structuredReturn(true, 200, 'Player email retrieved successfully', findResult.user.email)
    } catch (err) {
        logger.error('repo/player', 'Error reading player email by player UUID', err)
        return structuredReturn(false, 500, 'Error reading player email by player UUID')
    }
}
