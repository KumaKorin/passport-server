import { processProfileBind } from '@processor/bind.processor'
import { BindPlayerRequest, bindPlayerRequestSchema } from '@schema/bind.schema'
import { omitDeepKeys, structuredResponse } from '@util/common.util'
import { setSecureCookie, SetSecureCookieConfig } from '@util/cookie.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const playerBindHandler = async (req: FastifyRequest<{ Body: BindPlayerRequest }>, reply: FastifyReply) => {
    logger.debug('controller/bind', 'Received player bind request')
    if (req.bind?.token == null)
        return reply.status(400).send(structuredResponse(false, 400, 'message.bind.token_missing'))

    try {
        const processPayload = bindPlayerRequestSchema.parse(req.body)

        const bindResult = await processProfileBind(processPayload, req.bind.data)

        if (!bindResult.status)
            return reply
                .status(bindResult.code || 500)
                .send(
                    structuredResponse(
                        false,
                        bindResult.code || 500,
                        bindResult.message || 'message.bind.player_bind_failed'
                    )
                )

        if (
            processPayload.type === 'existing' &&
            bindResult.data &&
            'session' in bindResult.data &&
            bindResult.data.session?.token
        ) {
            const cookieOptions: SetSecureCookieConfig = {
                name: 'passport-session',
                value: bindResult.data.session.token
            }
            setSecureCookie(reply, cookieOptions)
        }
        const exclude = ['session', 'createdAt', 'updatedAt', 'deletedAt'] as const
        const safeData = omitDeepKeys(bindResult.data, exclude)

        return reply
            .status(200)
            .send(structuredResponse(true, 200, bindResult.message || 'message.bind.player_bind_successful', safeData))
    } catch (error) {
        logger.error('controller/bind', 'Error processing player bind request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
