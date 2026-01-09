import { processPlayerBind } from '@processor/bind.processor'
import { PlayerBind } from '@schema/bind.schema'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const playerBindHandler = async (req: FastifyRequest<{ Body: PlayerBind }>, reply: FastifyReply) => {
    logger.debug('controller/bind', 'Received player bind request')
    if (req.bind?.token == null) return reply.status(400).send(structuredResponse(false, 400, 'Bind token missing'))

    try {
        const { type, args, player } = req.body
        const bindResult = await processPlayerBind(
            type,
            req.bind.token,
            { playerUUID: player.uuid, playerName: player.name },
            args,
            req.session?.data
        )

        if (!bindResult.status) {
            const code = bindResult.code
            const responseCode = code >= 400 && code < 600 ? 400 : 500

            return reply
                .status(responseCode)
                .send(structuredResponse(false, responseCode, bindResult.message || 'message.bind.player_bind_failed'))
        }

        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'message.bind.player_bind_successful', bindResult.data || undefined))
    } catch (error) {
        logger.error('controller/bind', 'Error processing player bind request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
