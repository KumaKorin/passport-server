import { processVerifierVerifyData } from '@processor/verifier.processor'
import { VerifierActions } from '@schema/api/verifier/route.schema'
import { VerifierQuery } from '@schema/verifier.schema'
import { structuredResponse } from '@util/common.util'
import { setSecureCookie } from '@util/cookie.util'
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
        if (next === VerifierActions.Login && payload.session) {
            setSecureCookie(reply, {
                name: 'passport-session',
                value: payload.session
            })
        }

        return reply.status(200).send(structuredResponse(true, 200, 'message.verifier.success', processResult.data))
    } catch (err) {
        logger.error('controller/verifier', 'Error processing verifier request', err)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
