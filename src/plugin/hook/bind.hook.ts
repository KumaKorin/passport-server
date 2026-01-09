import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

// 验证是否有 Bind Token
export const bindHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/bind', 'client hook triggered', { url: req.url, method: req.method })

    const bindToken = req.cookies['bind-token']
    if (!bindToken) return reply.code(400).send(structuredReturn(false, 400, 'Bind token missing'))

    req.bind = { token: bindToken }
}
