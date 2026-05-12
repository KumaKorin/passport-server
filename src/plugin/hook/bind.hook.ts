import { readBindTokenData } from '@service/token.service'
import { structuredReturn } from '@util/common.util'
import { readSecureCookie } from '@util/cookie.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

// 验证是否有 Bind Token
export const bindHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/bind', 'client hook triggered', { url: req.url, method: req.method })

    const bindToken = readSecureCookie(req, 'bind-session')

    if (!bindToken) return reply.code(400).send(structuredReturn(false, 400, 'Bind token missing or invalid'))

    const readResult = await readBindTokenData(bindToken)

    if (!readResult.status || !readResult.data)
        return reply.code(400).send(structuredReturn(false, 400, 'Invalid or expired bind token'))

    req.bind = { token: bindToken, data: readResult.data }
}
