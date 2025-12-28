import { cache } from '@repo/cache.repo'
import { generateHex, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

export const generateBindToken = async (playerUUID: string) => {
    logger.debug('service/token', 'Generating bind token', { playerUUID })
    try {
        const rawToken = await generateHex(32)
        if (!rawToken.status || !rawToken.data) return structuredReturn(false, 500, 'Error generating bind token')

        const bindToken = `bind_${rawToken.data}`

        const insertResult = await cache.insertCache(bindToken, playerUUID, 300, true)
        if (!insertResult) return structuredReturn(false, 500, 'Error generating bind token')

        return structuredReturn(true, 200, 'Bind token generated successfully', { bindToken })
    } catch (error) {
        logger.error('service/token', 'Error generating bind token', error)
        return structuredReturn(false, 500, 'Error generating bind token')
    }
}

export const verifyBindToken = async (bindToken: string, playerUUID: string) => {
    logger.debug('service/token', 'Verifying bind token', { bindToken, playerUUID })
    try {
        const cachedPlayerUUID = await cache.readCache<string>(bindToken)
        if (!cachedPlayerUUID) return structuredReturn(false, 400, 'Invalid or expired bind token')

        if (cachedPlayerUUID !== playerUUID)
            return structuredReturn(false, 400, 'Bind token does not match the provided player UUID')

        return structuredReturn(true, 200, 'Bind token verified successfully')
    } catch (error) {
        logger.error('service/token', 'Error verifying bind token', error)
        return structuredReturn(false, 500, 'Error verifying bind token')
    }
}
