import { processVerifierVerifyData } from '@processor/verifier.processor'
import { AuditService } from '@service/audit.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'
import { VerifierQuery } from 'src/schema/verifier.schema'

export const verifierController = async (req: FastifyRequest<{ Querystring: VerifierQuery }>, reply: FastifyReply) => {
    logger.debug('controller/verifier', 'Received verifier request', req.query)
    try {
        const { data, hash } = req.query
        const processResult = await processVerifierVerifyData(data, hash)
        if (!processResult.status) {
            logger.warn('controller/verifier', `Verifier processing failed: ${processResult.message}`)
            AuditService.recordAudit({
                action: 'verifier_failed',
                details: { reason: processResult.message, query: req.query },
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'] || 'unknown'
            })
            return reply.status(400).send(structuredResponse(false, 400, 'message.verifier.invalid'))
        }
    } catch (err) {
        logger.error('controller/verifier', 'Error processing verifier request', err)
        return reply.status(500).send({ code: 500, message: 'Internal server error' })
    }
}
