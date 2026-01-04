import { processIntrospectTokenReading } from '@processor/introspect.processor'
import { rotateIntrospectToken } from '@service/introspect.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const introspectReadHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.info('controller/introspect', 'Introspect endpoint called', { url: req.url, method: req.method })

    const { token, data } = req.introspect || {}

    try {
        if (!token || !data) {
            reply.status(400).send(structuredResponse(false, 400, 'Invalid or missing introspect token'))
            return
        }

        const processedIntrospectToken = await processIntrospectTokenReading(token)
        if (!processedIntrospectToken.status || !processedIntrospectToken.data)
            return reply.code(500).send(structuredResponse(false, 500, 'Error processing introspect token'))

        return reply.status(200).send(
            structuredResponse(true, 200, 'Introspect token valid', {
                introspect: token,
                ...processedIntrospectToken.data
            })
        )
    } catch (error) {
        logger.error('controller/introspect', 'Error in introspect endpoint', { error })
        reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}

export const introspectRotateHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.info('controller/introspect', 'Introspect rotate endpoint called', { url: req.url, method: req.method })

    const { token, data } = req.introspect || {}

    try {
        if (!token || !data) {
            reply.status(401).send(structuredResponse(false, 400, 'Invalid or missing introspect token'))
            return
        }

        if (!data.need_rotate) {
            reply.status(400).send(structuredResponse(false, 400, 'Introspect token does not require rotation'))
            return
        }

        const rotateResult = await rotateIntrospectToken(token)
        if (!rotateResult.status || !rotateResult.data || rotateResult.code !== 200) {
            reply.status(500).send(structuredResponse(false, 500, 'Rotation failed'))
            return
        }

        reply.status(200).send(
            structuredResponse(true, 200, 'Introspect token rotated successfully', {
                introspect: rotateResult.data
            })
        )
        return
    } catch (error) {
        logger.error('controller/introspect', 'Error in introspect rotate endpoint', { error })
        reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}
