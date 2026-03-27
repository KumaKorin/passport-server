import { processVerifierVerifyData, VerifierActions } from '@processor/verifier.processor'
import { VerifierQuery } from '@schema/verifier.schema'
import { AuditService } from '@service/audit.service'
import { structuredResponse } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const verifyRequestHandler = async (
    req: FastifyRequest<{ Querystring: VerifierQuery }>,
    reply: FastifyReply
) => {
    logger.debug('controller/verifier', 'Received verifier request')
    try {
        const { data, hash } = req.query
        const processResult = await processVerifierVerifyData(data, hash)
        if (!processResult.status || !processResult.data) {
            logger.warn('controller/verifier', `Verifier processing failed: ${processResult.message}`)
            AuditService.recordAudit({
                action: 'verifier_failed',
                details: { reason: processResult.message, query: req.query },
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'] || 'unknown'
            })
            return reply.status(400).send(structuredResponse(false, 400, 'message.verifier.invalid'))
        }

        if (processResult.data.next === VerifierActions.BindPlayer && processResult.data.payload.bind_token) {
            reply.setCookie('bind-token', (processResult.data.payload.bind_token as string) || '', {
                path: '/',
                httpOnly: true,
                maxAge: 30 * 60,
                sameSite: 'lax',
                secure: appConfig('PRODUCTION', 'boolean', false) as boolean
            })
        }
        await AuditService.recordAudit({
            action: 'verifier_success',
            details: { query: req.query },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'] || 'unknown'
        })
        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'message.verifier.success', processResult.data || null))
    } catch (err) {
        logger.error('controller/verifier', 'Error processing verifier request', err)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
