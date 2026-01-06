import { processClientExchange } from '@processor/client.processor'
import { IntrospectExchange } from '@schema/client.schema'
import { AuditService } from '@service/audit.service'
import { structuredResponse } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const introspectExchangeHandler = async (
    req: FastifyRequest<{ Body: IntrospectExchange }>,
    reply: FastifyReply
) => {
    logger.info('controller/client', 'Introspect exchange endpoint called')

    const {
        client_name: clientName,
        client_redirect: clientRedirect,
        session_token: sessionToken,
        profile_id: profileId,
        need_ticket: needTicket
    } = req.body

    if (!req.verifiedClient?.verified)
        return reply.status(400).send(structuredResponse(false, 400, 'Client not verified'))

    if (!req.body || !sessionToken) return reply.status(400).send(structuredResponse(false, 400, 'Invalid request'))

    try {
        const processResult = await processClientExchange(
            needTicket,
            sessionToken,
            clientName,
            clientRedirect,
            profileId || undefined
        )

        if (!processResult.status || !processResult.data) {
            await AuditService.recordAudit({
                action: 'client_exchange_failed',
                details: { clientName, sessionToken: '******', error: 'Exchange failed' },
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'] || 'unknown'
            })
            return reply.status(500).send(structuredResponse(false, 500, 'Exchange failed'))
        }

        if (processResult.code === 300 && typeof processResult.data === 'object' && 'ticket' in processResult.data) {
            await AuditService.recordAudit({
                action: 'client_exchange_profile_selection_required',
                details: { clientName, redirectUrl: clientRedirect },
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'] || 'unknown'
            })
            return reply.status(300).send(
                structuredResponse(processResult.status, 300, processResult.message, {
                    direct_to: `${appConfig('DOMAIN', 'string') as string}/profile/select?ticket=${processResult.data?.ticket}`
                })
            )
        }

        await AuditService.recordAudit({
            action: 'client_exchange_success',
            details: { clientName, profileId },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'] || 'unknown'
        })
        return reply
            .status(processResult.code)
            .send(structuredResponse(processResult.status, 200, processResult.message, processResult.data))
    } catch (error) {
        logger.error('controller/client', 'Error in introspect exchange endpoint', { error })
        reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}
