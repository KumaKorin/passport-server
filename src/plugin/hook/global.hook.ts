import { ContextService } from '@service/context.service'
import { PassportGuard } from '@service/passportguard.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { randomUUID } from 'crypto'
import { FastifyReply, FastifyRequest, HookHandlerDoneFunction } from 'fastify'

export const globalHook = (req: FastifyRequest, reply: FastifyReply, done: HookHandlerDoneFunction) => {
    const userAgentHeader = req.headers['user-agent']
    const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader
    const requestId = randomUUID()
    // 1. 初始化上下文并将后续整个请求生命周期（done）包裹在 ALS 中
    ContextService.runInGlobalContext(
        {
            ipAddress: req.ip,
            userAgent: userAgent ?? '',
            operatorId: undefined,
            userId: undefined,
            profileId: undefined,
            isAdminOperation: false,
            requestId
        },
        async () => {
            try {
                // 2. 在 ALS 上下文内执行异步检查
                const guard = await PassportGuard.isBanned(req.ip)
                if (guard.banned) {
                    return reply
                        .status(429)
                        .send(
                            structuredResponse(
                                false,
                                429,
                                `Too many suspicious activities detected from this IP, please try again later`,
                                { requestId }
                            )
                        )
                    // 注意：这里由于调用了 send，不需要再调用 done()，否则 fastify 会认为请求还要往下走
                }
                // 放行，继续执行后续生命周期
                done()
            } catch (err) {
                logger.error('hook/global', 'Error in global hook', err)
                done()
            }
        }
    )
}
