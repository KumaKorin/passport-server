import { AuditService } from '@service/audit.service'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

/**
 * Captcha hook skeleton.
 *
 * 你后续可以在这里接入：
 * 1. 从 header / cookie / body 读取 captcha token
 * 2. 调用你的 captcha provider 验证
 * 3. 成功后写入 ContextService.setGlobalContext({ captchaVerified: true })
 * 4. 失败时直接返回 4xx
 *
 * 当前骨架默认只在已命中 guard captcha 状态时进行占位拦截。
 */
export const captchaHook = async (req: FastifyRequest, reply: FastifyReply) => {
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

    // TODO: 在这里实现真实的 captcha 校验逻辑
    // 示例：
    // const captchaToken = req.headers['x-captcha-token']
    // const verifyResult = await verifyCaptcha(captchaToken)
    // if (!verifyResult.success) {
    //     return reply.code(403).send(structuredResponse(false, 403, 'Captcha verification required'))
    // }

    // 校验成功后记得写入上下文，供 PassportGuard.evaluateAction 识别
    // ContextService.setGlobalContext({ captchaVerified: true })

    AuditService.recordSecurityLog({
        action: 'security.passportGuard.request.challenge.required',
        details: { ipAddress: req.ip, userAgent: req.headers['user-agent'] ?? '', level: guardState.level }
    })
    return reply.code(403).send(structuredResponse(false, 403, 'Captcha verification required for this request'))
}
