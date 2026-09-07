import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

/**
 * Primary 主会话权限守卫钩子
 *
 * @requires sessionHook 必须依赖 `sessionHook` 先行解析出 `req.session`
 *
 * - **职责**: 保护敏感操作路由（如全局登出、主角色变更、高权应用授权等），要求会话必须具有 Primary 权限
 * - **依赖/前置**: **必须依赖 `sessionHook` 先行** 解析出 `req.session`
 * - **拦截响应**: 未登录返回 `401`；为次要会话 (`isPrimary !== true`) 时拦截并返回 `403` 提示需要提权
 */
export const sessionPrimaryGuardHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/sessionPrimaryGuard', 'Session primary guard hook triggered', {
        url: req.url,
        method: req.method
    })

    const currentSession = req.session

    if (!currentSession?.token || !currentSession?.data)
        return reply.status(401).send(structuredResponse(false, 401, 'Login required', { hook: 'sessionPrimaryGuard' }))

    if (!currentSession.data.isPrimary)
        return reply.status(403).send(
            structuredResponse(false, 403, 'Primary session required, elevate current session before proceeding', {
                hook: 'sessionPrimaryGuard'
            })
        )
}
