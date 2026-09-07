import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

/**
 * 登录态强制守卫钩子
 *
 * @requires sessionHook 必须依赖 `sessionHook` 先行解析出 `req.session`
 *
 * - **职责**: 确保请求必须携带有效且未过期的登录 Session
 * - **依赖/前置**: **必须依赖 `sessionHook` 先行** 解析出 `req.session`
 * - **拦截响应**: `req.session` 缺失或无效时直接中断并返回 `401 Login required`
 */
export const sessionRequiredHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/sessionRequired', 'Session required hook triggered', { url: req.url, method: req.method })

    const currentSession = req.session
    //判断当前 req 是否携带 session
    if (!currentSession?.token || !currentSession?.data)
        return reply.status(401).send(structuredResponse(false, 401, 'Login required'))
}
