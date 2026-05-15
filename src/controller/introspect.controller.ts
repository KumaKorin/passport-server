import { processAppIntrospectRedeem } from '@processor/app.processor'
import { AuditService } from '@service/audit.service'
import { rotateIntrospect } from '@service/introspect.service'
import { PassportGuard } from '@service/passportguard.service'
import { structuredResponse } from '@util/common.util'
import { controllerErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const introspectHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('controller/introspect', 'Introspect handler triggered', { url: req.url, method: req.method })

    // 验证 App 和 Introspect 是否已被 Hook 验证。
    const { app, introspect } = req
    if (!app || !introspect) return reply.status(400).send(structuredResponse(false, 400, 'Request Unauthorized'))
    if (app.id !== introspect.data.appId) {
        AuditService.recordSecurityLog({
            action: 'security.dangerouslyRequest.app.introspectNotGenerateByThisApp',
            details: { appId: app.id }
        })
        PassportGuard.count('app.introspect.unmatchedAppId')
        return reply.status(400).send(structuredResponse(false, 400, 'Request Unauthorized'))
    }

    try {
        const processedIntrospectToken = await processAppIntrospectRedeem(introspect.token, app.id)
        if (!processedIntrospectToken.status || !processedIntrospectToken.data)
            return reply.code(400).send(structuredResponse(false, 400, 'Invalid introspect token'))

        return reply.status(200).send(
            structuredResponse(true, 200, 'Introspect token is valid', {
                ...processedIntrospectToken.data
            })
        )
    } catch (error) {
        return controllerErrorHandler(error, 'controller/introspect', 'Error processing introspect request', reply)
    }
}

export const introspectRotateHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('controller/introspect', 'Introspect rotate handler triggered', { url: req.url, method: req.method })

    try {
        const { app, introspect } = req
        if (!app || !introspect) return reply.status(400).send(structuredResponse(false, 400, 'Request Unauthorized'))
        if (app.id !== introspect.data.appId) {
            AuditService.recordSecurityLog({
                action: 'security.dangerouslyRequest.app.introspectNotGenerateByThisApp',
                details: { appId: app.id }
            })
            PassportGuard.count('app.introspect.unmatchedAppId')
            return reply.status(400).send(structuredResponse(false, 400, 'Request Unauthorized'))
        }

        const processIntrospectResult = await rotateIntrospect(introspect.token)
        if (!processIntrospectResult.status || !processIntrospectResult.data)
            return reply.status(400).send(structuredResponse(false, 400, 'Failed to rotate introspect token'))

        return reply.status(200).send(
            structuredResponse(true, 200, 'Introspect token rotated successfully', {
                ...processIntrospectResult.data
            })
        )
    } catch (error) {
        return controllerErrorHandler(
            error,
            'controller/introspect',
            'Error processing introspect rotate request',
            reply
        )
    }
}
