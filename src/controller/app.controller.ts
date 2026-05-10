import { processAppTicketInitialization, processAppTicketRedemption } from '@processor/app.processor'
import { AppInitializeTicketRequest, AppRedeemTicketRequest } from '@schema/app.schema'
import { PassportGuard } from '@service/passportguard.service'
import { structuredResponse } from '@util/common.util'
import { controllerErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const InitializeAppTicketController = async (
    req: FastifyRequest<{ Body: AppInitializeTicketRequest }>,
    reply: FastifyReply
) => {
    logger.debug('controller/app', 'Initializing app ticket', { url: req.url, method: req.method })
    try {
        const { id: appId } = req.app!
        const { redirect_url: redirectUrl } = req.body

        if (!appId) {
            logger.warn('controller/app', 'App ID is missing in request context')
            PassportGuard.count('app.request.unauthorized')
            return reply.status(403).send(structuredResponse(false, 403, 'Request Unauthorized!'))
        }

        if (!redirectUrl) {
            logger.warn('controller/app', 'Redirect URL is missing in request body')
            return reply.status(400).send(structuredResponse(false, 400, 'Redirect URL is required'))
        }

        const processResult = await processAppTicketInitialization(appId, redirectUrl)

        if (!processResult.status || !processResult.data)
            return reply
                .status(processResult.code || 500)
                .send(structuredResponse(false, 500, 'Error initializing app ticket'))

        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'App ticket initialized successfully', processResult.data))
    } catch (error) {
        return controllerErrorHandler(error, 'controller/app', 'Error initializing app ticket', reply)
    }
}

export const RedeemAppTicketController = async (
    req: FastifyRequest<{ Body: AppRedeemTicketRequest }>,
    reply: FastifyReply
) => {
    logger.debug('controller/app', 'Redeeming app ticket', { url: req.url, method: req.method })
    try {
        const { id: appId } = req.app!
        const { ticket } = req.body

        if (!appId) {
            logger.warn('controller/app', 'App ID is missing in request context')
            PassportGuard.count('app.request.unauthorized')
            return reply.status(403).send(structuredResponse(false, 403, 'Request Unauthorized!'))
        }

        if (!ticket) {
            logger.warn('controller/app', 'Ticket is missing in request body')
            return reply.status(400).send(structuredResponse(false, 400, 'Ticket is required'))
        }

        const processResult = await processAppTicketRedemption(ticket, appId)

        if (!processResult.status || !processResult.data)
            return reply.status(500).send(structuredResponse(false, 500, 'Error redeeming app ticket'))

        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'App ticket redeemed successfully', processResult.data))
    } catch (error) {
        return controllerErrorHandler(error, 'controller/app', 'Error redeeming app ticket', reply)
    }
}
