import { findSession, revokeSession, rotateSession } from '@service/session.service'
import { currentTimestamp } from '@util/common.util'
import { clearSecureCookie, readSecureCookie, setSecureCookie, SetSecureCookieConfig } from '@util/cookie.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

/**
 * Session 会话解析与自动轮换钩子
 *
 * - **职责**: 从 Cookie 解析用户 Session 状态，并在接近过期时自动执行无感轮换 (Rotation)
 * - **输入来源**: Cookie `passport-session`
 * - **挂载属性**: `req.session = { token, data }`（若未登录或失效则置为 `undefined` 放行）
 * - **副作用**: 若 Session 失效会自动清除 Cookie；若命中轮换规则会自动写回新的 `passport-session` Cookie
 */
export const sessionHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/session', 'Session hook triggered', { url: req.url, method: req.method })

    const sessionCookie = readSecureCookie(req, 'passport-session')

    if (!sessionCookie) {
        clearSecureCookie(reply, { name: 'passport-session' })
        req.session = undefined
        return
    }

    // Session 状态获取
    const { status, data } = await findSession(sessionCookie)

    // 若获取失败或无数据则清除 Session
    if (!status || !data) {
        clearSecureCookie(reply, { name: 'passport-session' })
        await revokeSession(sessionCookie)
        req.session = undefined
        return
    }

    // 如果session过期则清除session
    if (currentTimestamp() > data.expiredAt) {
        clearSecureCookie(reply, { name: 'passport-session' })
        await revokeSession(sessionCookie)
        req.session = undefined
        return
    }

    // 如果session需要轮换
    if (data.needRotate) {
        logger.info('hook/session', 'Session token needs rotation')
        const { status, data: newSessionToken } = await rotateSession(sessionCookie)
        if (status && newSessionToken) {
            const cookieOptions: SetSecureCookieConfig = {
                name: 'passport-session',
                value: newSessionToken.token,
                maxAgeSec: 30 * 24 * 3600
            }

            setSecureCookie(reply, cookieOptions)

            req.session = { token: newSessionToken.token, data: newSessionToken.tokenData }
            return
        }
    }

    req.session = { token: sessionCookie, data }
}
