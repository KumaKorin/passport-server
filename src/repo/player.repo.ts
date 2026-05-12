import { PlayerRole } from '@generated/prisma/enums'
import { PlayerUpdateInput } from '@generated/prisma/models'
import { db } from '@repo/index.repo'
import { structuredReturn } from '@util/common.util'
import { repoErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export const insertPlayer = async (playerUUID: string, playerName: string, role?: PlayerRole) => {
    logger.debug('repo/player', 'Inserting player', { playerUUID, playerName, role })

    const playerRole = (role && { role: role }) || null

    try {
        const player = await db.player.create({
            data: {
                uuid: playerUUID,
                playerName: playerName,
                ...playerRole
            }
        })

        return structuredReturn(true, 200, 'Player inserted successfully', { player })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error inserting player')
    }
}

type UpdatePlayerPatch = Pick<PlayerUpdateInput, 'playerName' | 'role' | 'updatedAt'>

export const updatePlayer = async (identifier: 'id' | 'uuid', value: string, patch: UpdatePlayerPatch) => {
    logger.debug('repo/player', 'Updating player', { identifier, value, patch })

    try {
        const whereField = identifier === 'id' ? { id: value } : { uuid: value }

        const dataToUpdate = Object.fromEntries(
            Object.entries(patch).filter(([, value]) => value !== null && value !== undefined)
        ) satisfies UpdatePlayerPatch

        const playerUpdateResult = await db.player.update({
            where: whereField,
            data: dataToUpdate
        })

        return structuredReturn(true, 200, 'Player updated successfully', { player: playerUpdateResult })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error updating player')
    }
}

export const readPlayer = async (identifier: 'id' | 'uuid', value: string) => {
    logger.debug('repo/player', 'Reading player', { identifier, value })

    try {
        const whereField = identifier === 'id' ? { id: value } : { uuid: value }

        const player = await db.player.findUnique({
            where: whereField
        })

        if (!player) {
            return structuredReturn(true, 404, 'Player not found')
        }

        return structuredReturn(true, 200, 'Player found successfully', { player })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error reading player')
    }
}

export const readPlayerByPlayerName = async (playerName: string) => {
    logger.debug('repo/player', 'Reading player by player name', { playerName })

    try {
        const player = await db.player.findMany({
            where: {
                playerName
            }
        })
        if (!player || player.length === 0)
            return structuredReturn(true, 404, 'Player not found with this player name' + playerName, null)

        return structuredReturn(true, 200, 'Player found', { player })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error reading player by player name')
    }
}

export const readPlayerWithProfile = async (identifier: 'id' | 'uuid', value: string) => {
    logger.debug('repo/player', 'Reading player with profile', { identifier, value })

    try {
        const whereField = identifier === 'id' ? { id: value } : { uuid: value }

        const player = await db.player.findUnique({
            where: whereField,
            include: {
                profile: {
                    where: {
                        deletedAt: null
                    }
                }
            }
        })

        if (!player) {
            return structuredReturn(true, 404, 'Player not found')
        }

        return structuredReturn(true, 200, 'Player with profiles found successfully', { ...player })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error reading player with profiles')
    }
}

export const readPlayerByProfile = async (profileId: string) => {
    logger.debug('repo/player', 'Reading player by profileId', { profileId })

    try {
        const profile = await db.profile.findUnique({
            where: {
                id: profileId
            },
            include: {
                player: true
            }
        })

        if (!profile?.player) return structuredReturn(true, 404, 'Player not found for this profileId')

        return structuredReturn(true, 200, 'Player found successfully', profile.player)
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error reading player by profileId')
    }
}

export const listPlayers = async (offset: number, limit: number) => {
    logger.debug('repo/player', 'Listing players', { offset, limit })

    try {
        const players = await db.player.findMany({
            skip: offset,
            take: limit,
            include: {
                profile: {
                    where: {
                        deletedAt: null
                    },
                    select: {
                        id: true,
                        userId: true,
                        isPrimary: true
                    }
                }
            }
        })

        return structuredReturn(true, 200, 'Players listed successfully', players)
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error listing players')
    }
}

export const isPlayerExist = async (identifier: 'id' | 'uuid', value: string) => {
    logger.debug('repo/player', 'Checking if player exists', { identifier, value })

    try {
        const whereField = identifier === 'id' ? { id: value } : { uuid: value }

        const player = await db.player.count({
            where: whereField
        })

        return structuredReturn(true, 200, 'Player existence checked successfully', { exists: player > 0 })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error checking if player exists')
    }
}

export const readProfileByPlayerUUID = async (playerUUID: string) => {
    logger.debug('repo/player', 'Reading profile by playerUUID', { playerUUID })
    try {
        const profile = await db.player.findUnique({
            where: {
                uuid: playerUUID
            },
            select: {
                profile: true
            }
        })

        if (!profile?.profile) {
            return structuredReturn(true, 404, 'Profile not found')
        }

        return structuredReturn(true, 200, 'Profile found', { ...profile })
    } catch (error) {
        return repoErrorHandler(error, 'repo/player', 'Error reading profile by playerUUID')
    }
}
