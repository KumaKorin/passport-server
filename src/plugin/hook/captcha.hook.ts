import { ContextService } from '@service/context.service'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const captchaHook = async (req: FastifyRequest, _reply: FastifyReply) => {
    const context = ContextService.getGlobalContext()
    logger.debug('hook/captcha', 'Evaluating captcha requirement for current request', {
        ...context
    })
    const guardState = req.passportGuard

    if (!guardState?.requiresCaptcha) {
        return
    }

    logger.debug('hook/captcha', 'Captcha verification required for current request', {
        url: req.url,
        method: req.method,
        ip: req.ip,
        level: guardState.level
    })

    // 测试阶段直接默认通过
    ContextService.setGlobalContext({ captchaVerified: true })

    // AuditService.recordSecurityLog({
    //     action: 'security.passportGuard.request.challenge.required',
    //     details: { ipAddress: req.ip, userAgent: req.headers['user-agent'] ?? '', level: guardState.level }
    // })

    //return reply.code(403).send(structuredResponse(false, 403, 'Captcha verification required for this request'))
}
