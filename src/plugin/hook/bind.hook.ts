import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

// 验证是否有 Bind Token
export const bindHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/bind', 'client hook triggered', { url: req.url, method: req.method })

    const rawCookie = req.cookies['bind-session'] ? req.unsignCookie(req.cookies['bind-session']) : null
    
    if (!rawCookie || !rawCookie.valid || !rawCookie.value) {
        return reply.code(400).send(structuredReturn(false, 400, 'Bind token missing or invalid'))
    }

    req.bind = { token: rawCookie.value }
}
