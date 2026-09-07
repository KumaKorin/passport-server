import { AuditService } from '@service/audit.service'
import { ContextService } from '@service/context.service'
import { PassportGuard } from '@service/passportguard.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { randomUUID } from 'crypto'
import { FastifyReply, FastifyRequest } from 'fastify'

/**
 * 全局前置处理钩子 (onRequest)
 *
 * - **职责**: 初始化全链路 Request ID 与异步请求上下文 (ALS)，执行 PassportGuard IP 封禁拦截
 * - **输入来源**: `req.ip`、Header `user-agent`
 * - **挂载属性**: `reply` 响应头注入 `X-MIAOMC-Passport-Request`，初始化 `ContextService.enterWith(...)`，挂载 `req.passportGuard`
 * - **拦截响应**: IP 处于封禁状态时直接中断并返回 `429 Too Many Requests`
 */
export const globalHook = async (req: FastifyRequest, reply: FastifyReply) => {
    const userAgentHeader = req.headers['user-agent']
    const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader
    const requestId = randomUUID()
    reply.header('X-MIAOMC-Passport-Request', requestId)

    // 使用 enterWith 而非 run，让 ALS 上下文覆盖整个请求生命周期
    // （onRequest → preHandler → route handler → onSend）
    // 每个 HTTP 请求来自独立的 I/O 事件，拥有独立的异步上下文，不会产生并发污染
    ContextService.enterWith({
        ipAddress: req.ip,
        userAgent: userAgent ?? '',
        operatorId: undefined,
        userId: undefined,
        profileId: undefined,
        isAdminOperation: false,
        challengeEnabled: true,
        challengeVerified: false,
        requestId
    })

    const guardState = await PassportGuard.getGuardState(req.ip)
    req.passportGuard = guardState

    if (guardState.banned) {
        logger.warn('hook/global', 'Blocked request from banned IP', { ip: req.ip, requestId })

        AuditService.recordSecurityLog({
            action: 'security.passportGuard.request.blockedByIp',
            details: { ipAddress: req.ip, userAgent: userAgent ?? '', level: guardState.level },
            requestId
        })
        return reply
            .status(429)
            .send(
                structuredResponse(
                    false,
                    429,
                    'Too many suspicious activities detected from this IP, please try again later',
                    { requestId }
                )
            )
    }
}
