import { processPlayerBind } from '@processor/bind.processor'
import { PlayerBind, playerBindSchema } from '@schema/bind.schema'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

/* TODO：新用户或已有账户绑定后
    1. 记录审计日志，区分新用户绑定和已有账户绑定
    2. 直接颁发 Session Token，允许用户继续后续操作，无需再次登录
    3. 如用户已经登陆，但选择绑定，可直接执行操作，无需求用户再次输入密码验证
*/
export const playerBindHandler = async (req: FastifyRequest<{ Body: PlayerBind }>, reply: FastifyReply) => {
    logger.debug('controller/bind', 'Received player bind request')
    if (req.bind?.token == null) return reply.status(400).send(structuredResponse(false, 400, 'Bind token missing'))

    try {
        const processPayload = playerBindSchema.parse(req.body)

        const bindResult = await processPlayerBind(processPayload, req.bind.token, req.session?.data)

        if (!bindResult.status) {
            const code = bindResult.code
            const responseCode = code >= 400 && code < 600 ? 400 : 500

            return reply
                .status(responseCode)
                .send(structuredResponse(false, responseCode, bindResult.message || 'message.bind.player_bind_failed'))
        }

        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'message.bind.player_bind_successful', bindResult.data || undefined))
    } catch (error) {
        logger.error('controller/bind', 'Error processing player bind request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'error.internal_server_error'))
    }
}
