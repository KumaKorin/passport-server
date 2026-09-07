import { readBindTokenData } from '@service/token.service'
import { structuredReturn } from '@util/common.util'
import { readSecureCookie } from '@util/cookie.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

/**
 * Bind Session 校验钩子
 *
 * - **职责**: 解析并验证第三方绑定/换绑流程中的临时 Bind Token
 * - **输入来源**: Cookie `bind-session`
 * - **挂载属性**: `req.bind = { token, data }`
 * - **拦截响应**: Token 缺失、无效或过期时中断并返回 `400`
 */
export const bindHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/bind', 'client hook triggered', { url: req.url, method: req.method })

    const bindToken = readSecureCookie(req, 'bind-session')

    if (!bindToken) return reply.code(400).send(structuredReturn(false, 400, 'Bind token missing or invalid'))

    const readResult = await readBindTokenData(bindToken)

    if (!readResult.status || !readResult.data)
        return reply.code(400).send(structuredReturn(false, 400, 'Invalid or expired bind token'))

    req.bind = { token: bindToken, data: readResult.data }
}
