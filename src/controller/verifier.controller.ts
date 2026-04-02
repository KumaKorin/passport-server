import { processVerifierVerifyData } from '@processor/verifier.processor'
import { VerifierActions } from '@schema/api/verifier/route.schema'
import { VerifierConflictRequest, VerifierQuery } from '@schema/verifier.schema'
import { AuditService } from '@service/audit.service'
import { revokeSessionToken } from '@service/session.service'
import { structuredResponse } from '@util/common.util'
import { setSecureCookie, SetSecureCookieConfig } from '@util/cookie.util'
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

        const { next, payload } = processResult.data

        // 场景 A: 需要绑定，下发临时 bind-session
        if (next === VerifierActions.BindPlayer && payload.bind_token) {
            setSecureCookie(reply, {
                name: 'bind-session',
                value: payload.bind_token as string,
                maxAgeSec: 30 * 60 // 30分钟有效期
            })
        }

        // 场景 B: 账号已绑定且动作是登录，种下真实免密 passport-session
        if (next === VerifierActions.Login && payload.session?.sessionToken) {
            setSecureCookie(reply, {
                name: 'passport-session',
                value: payload.session.sessionToken
            })
        }

        await AuditService.recordAudit({
            action: 'verifier_success',
            details: { nextAction: next, playerName: payload.player_name },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'] || 'unknown'
        })

        return reply.status(200).send(structuredResponse(true, 200, 'message.verifier.success', processResult.data))
    } catch (err) {
        logger.error('controller/verifier', 'Error processing verifier request', err)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}

// 处理 Session 冲突
export const verifierConflictHandler = async (
    req: FastifyRequest<{ Body: VerifierConflictRequest }>,
    reply: FastifyReply
) => {
    logger.debug('controller/verifier', 'Received verifier conflict request')
    try {
        const { token } = req.session!
        if (!token) {
            logger.warn('controller/verifier', 'No session token found during conflict resolution')
            return reply.status(400).send(structuredResponse(false, 400, 'message.verifier.no_session_token'))
        }

        const { resolveMethod, newSession } = req.body

        if (resolveMethod === 'replace') {
            const revokeResult = await revokeSessionToken(token)
            if (!revokeResult.status) {
                logger.warn(
                    'controller/verifier',
                    `Failed to revoke session token during conflict resolution: ${revokeResult.message}`
                )
                return reply
                    .status(400)
                    .send(structuredResponse(false, 400, 'message.verifier.conflict_resolution_failed'))
            }
            reply.clearCookie('passport-session')
            const verifierCookieConfig: SetSecureCookieConfig = {
                name: 'passport-session',
                value: newSession,
                maxAgeSec: 60 * 60 * 24 * 30
            }

            setSecureCookie(reply, verifierCookieConfig)
            return reply.status(200).send(structuredResponse(true, 200, 'message.verifier.conflict_resolved_replace'))
        }

        const revokeResult = await revokeSessionToken(newSession)
        if (!revokeResult.status) {
            logger.warn(
                'controller/verifier',
                `Failed to revoke new session token during conflict resolution: ${revokeResult.message}`
            )
            return reply.status(400).send(structuredResponse(false, 400, 'message.verifier.conflict_resolution_failed'))
        }

        return reply.status(200).send(structuredResponse(true, 200, 'message.verifier.conflict_resolved_skip'))
    } catch (err) {
        logger.error('controller/verifier', 'Error processing verifier conflict request', err)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
