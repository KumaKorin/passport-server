import { verifyPasswd } from '@service/auth.service'
import { createPlayerWithUser } from '@service/player.service'
import { SessionData } from '@service/session.service'
import { findUser } from '@service/user.service'
import { isEmail, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

interface UserLoginArguments {
    identifier: string
    password: string
}

interface PlayerInfo {
    playerUUID: string
    playerName: string
}

export const processPlayerCreateWithExisting = async (
    { identifier, password }: UserLoginArguments,
    { playerUUID, playerName }: PlayerInfo
) => {
    logger.debug('processor/player', 'Processing player create with existing user', { identifier, playerUUID })

    try {
        let identifierType: 'email' | 'username' = 'username'
        if (isEmail(identifier).status) {
            identifierType = 'email'
        }

        const verifyPasswdResult = await verifyPasswd(identifierType, identifier, password)
        if (!verifyPasswdResult.status || !verifyPasswdResult.data?.compare)
            return structuredReturn(false, 400, 'Invalid credentials')

        const findUserId = await findUser(identifierType, identifier)
        if (!findUserId.status || !findUserId.data) return structuredReturn(false, 500, 'Error finding user')

        const userId = findUserId.data.id

        const createPlayerResult = await createPlayerWithUser(playerUUID, playerName, userId)
        if (!createPlayerResult.status)
            return structuredReturn(false, createPlayerResult.code, createPlayerResult.message)

        return structuredReturn(true, 200, 'Player created and bound successfully', createPlayerResult.data)
    } catch (error) {
        logger.error('processor/player', 'Error processing player create with existing user', error)
        return structuredReturn(false, 500, 'Error processing player create with existing user')
    }
}

export const processPlayerCreateWithSession = async (
    sessionData: SessionData,
    { playerUUID, playerName }: PlayerInfo
) => {
    logger.debug('processor/player', 'Processing player create with session', { playerUUID })

    try {
        if (!sessionData) return structuredReturn(false, 401, 'Invalid or expired session token')

        const userId = sessionData.user_id
        const userName = sessionData.username

        const createPlayerResult = await createPlayerWithUser(playerUUID, playerName, userId)
        if (!createPlayerResult.status)
            return structuredReturn(false, createPlayerResult.code, createPlayerResult.message)

        return structuredReturn(true, 200, 'Player created and bound successfully', {
            username: userName,
            ...createPlayerResult.data
        })
    } catch (error) {
        logger.error('processor/player', 'Error processing player create with session', error)
        return structuredReturn(false, 500, 'Error processing player create with session')
    }
}
