import { ContextService } from '@service/context.service'
import { PassportGuard } from '@service/passportguard.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { randomUUID } from 'crypto'
import { FastifyReply, FastifyRequest } from 'fastify'

export const globalHook = async (req: FastifyRequest, reply: FastifyReply) => {
    const userAgentHeader = req.headers['user-agent']
    const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader
    const requestId = randomUUID()

    return ContextService.runInGlobalContext(
        {
            ipAddress: req.ip,
            userAgent: userAgent ?? '',
            operatorId: undefined,
            userId: undefined,
            profileId: undefined,
            isAdminOperation: false,
            captchaVerified: false,
            requestId
        },
        async () => {
            try {
                const guardState = await PassportGuard.getGuardState(req.ip)
                req.passportGuard = guardState

                if (guardState.banned) {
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
            } catch (err) {
                logger.error('hook/global', 'Error in global hook', err)
            }
        }
    )
}
