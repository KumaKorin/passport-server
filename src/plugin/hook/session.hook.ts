import { findSessionData, revokeSessionToken, rotateSessionToken } from '@service/session.service'
import { currentTimestamp } from '@util/common.util'
import { setSecureCookie, SetSecureCookieConfig } from '@util/cookie.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const sessionHook = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('hook/session', 'Session hook triggered', { url: req.url, method: req.method })

    // 如果未设置 passport-session 则直接返回
    if (!req.cookies['passport-session']) {
        req.session = undefined
        return
    }

    const rawCookie = req.unsignCookie(req.cookies['passport-session'])

    if (!rawCookie.valid || !rawCookie.value) {
        reply.clearCookie('passport-session', { path: '/' })
        req.session = undefined
        return
    }

    const sessionCookie = rawCookie.value

    // Session 状态获取
    const { status, data } = await findSessionData(sessionCookie)

    // 若获取失败或无数据则清除 Session
    if (!status || !data) {
        reply.clearCookie('passport-session', { path: '/' })
        await revokeSessionToken(sessionCookie)
        req.session = undefined
        return
    }

    // 如果session过期则清除session
    if (currentTimestamp() > data.expire_at) {
        reply.clearCookie('passport-session', { path: '/' })
        await revokeSessionToken(sessionCookie)
        req.session = undefined
        return
    }

    // 如果session需要轮换
    if (data.need_rotate) {
        logger.info('hook/session', 'Session token needs rotation')
        const { status, data: newSessionToken } = await rotateSessionToken(sessionCookie)
        if (status && newSessionToken) {
            const cookieOptions: SetSecureCookieConfig = {
                name: 'passport-session',
                value: newSessionToken.sessionToken,
                maxAgeSec: 30 * 24 * 3600
            }

            setSecureCookie(reply, cookieOptions)

            req.session = { token: newSessionToken.sessionToken, data }
            return
        }
    }

    req.session = { token: sessionCookie, data }
}
