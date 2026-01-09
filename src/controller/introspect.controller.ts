import { processIntrospectTokenReading } from '@processor/introspect.processor'
import { rotateIntrospectToken } from '@service/introspect.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const introspectReadHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.info('controller/introspect', 'Introspect endpoint called')

    const { token, data } = req.introspect || {}

    try {
        if (!token || !data) {
            reply.status(400).send(structuredResponse(false, 400, 'message.introspect.missing_token'))
            return
        }

        const processedIntrospectToken = await processIntrospectTokenReading(token)
        if (!processedIntrospectToken.status || !processedIntrospectToken.data)
            return reply.code(500).send(structuredResponse(false, 500, 'message.introspect.processing_error'))

        return reply.status(200).send(
            structuredResponse(true, 200, 'message.introspect.valid', {
                introspect: token,
                ...processedIntrospectToken.data
            })
        )
    } catch (error) {
        logger.error('controller/introspect', 'Error in introspect endpoint', { error })
        reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}

export const introspectRotateHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.info('controller/introspect', 'Introspect rotate endpoint called', { url: req.url, method: req.method })

    const { token, data } = req.introspect || {}

    try {
        if (!token || !data) {
            reply.status(400).send(structuredResponse(false, 400, 'message.introspect.missing_token'))
            return
        }

        if (!data.need_rotate) {
            reply.status(400).send(structuredResponse(false, 400, 'message.introspect.rotate.not_needed'))
            return
        }

        const rotateResult = await rotateIntrospectToken(token)
        if (!rotateResult.status || !rotateResult.data || rotateResult.code !== 200) {
            reply.status(500).send(structuredResponse(false, 500, 'message.introspect.rotate.failed'))
            return
        }

        reply.status(200).send(
            structuredResponse(true, 200, 'message.introspect.rotate.success', {
                introspect: rotateResult.data
            })
        )
        return
    } catch (error) {
        logger.error('controller/introspect', 'Error in introspect rotate endpoint', { error })
        reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
