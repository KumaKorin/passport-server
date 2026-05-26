import { findChallengePassKey } from '@service/challenge.service'
import { ContextService } from '@service/context.service'
import { structuredResponse } from '@util/common.util'
import { clearSecureCookie, readSecureCookie } from '@util/cookie.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const captchaHook = async (req: FastifyRequest, reply: FastifyReply) => {
    const guardState = req.passportGuard

    if (!guardState?.requiresCaptcha) {
        return
    }

    // Challenge 接口本身不需要 captcha 验证，否则死锁
    if (req.url === '/api/v1/challenge' || req.url.startsWith('/api/v1/challenge?')) {
        return
    }

    logger.debug('hook/captcha', 'Captcha verification required for current request', {
        url: req.url,
        method: req.method,
        ip: req.ip,
        level: guardState.level
    })

    // 读取 passKey cookie
    const passKey = readSecureCookie(req, 'passport-challenge-passkey')
    if (!passKey) {
        logger.debug('hook/captcha', 'No captcha passKey cookie found, returning 999')
        return reply.status(999).send(structuredResponse(false, 999, 'CAPTCHA REQUIRED'))
    }

    // 验证 passKey 有效性 + IP 绑定
    const passKeyResult = await findChallengePassKey(passKey, req.ip)
    if (!passKeyResult.status) {
        logger.debug('hook/captcha', 'Captcha passKey validation failed, returning 999', {
            message: passKeyResult.message
        })
        clearSecureCookie(reply, { name: 'passport-challenge-passkey' })
        return reply.status(999).send(structuredResponse(false, 999, 'CHALLENGE REQUIRED'))
    }

    ContextService.setGlobalContext({ captchaVerified: true })
}
