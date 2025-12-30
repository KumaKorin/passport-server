import { findIntrospectToken } from '@service/introspect.service'
import { currentTimestamp } from '@util/common.util'
import { introspectUtil } from '@util/introspect.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

interface IntrospectHeader {
    'x-miaomc-introspect': string
    'x-miaomc-client-name': string
    'x-miaomc-client-hash': string
    'x-miaomc-client-expires': number
}

export const introspectHook = async (req: FastifyRequest<{ Headers: IntrospectHeader }>, _reply: FastifyReply) => {
    logger.debug('hook/introspect', 'Introspect hook triggered', { url: req.url, method: req.method })

    if (!req.headers['x-miaomc-introspect']) {
        req.introspect = undefined
        return
    }

    const rawToken = req.headers['x-miaomc-introspect']

    const introspectToken = rawToken
    const clientName = req.headers['x-miaomc-client-name']
    const clientHash = req.headers['x-miaomc-client-hash']
    const clientExpires = req.headers['x-miaomc-client-expires']

    if (!clientName || !clientHash || !clientExpires || clientExpires < currentTimestamp()) {
        req.introspect = undefined
        return
    }

    const cacuHashResult = await introspectUtil.caculateHash(clientName, clientExpires, introspectToken)

    if (cacuHashResult !== clientHash) {
        req.introspect = undefined
        return
    }

    // Introspect Token 状态获取
    const { status, data } = await findIntrospectToken(introspectToken)

    // 若获取失败或无数据则清除 Introspect Token
    if (!status || !data) {
        req.introspect = undefined
        return
    }

    // 如果introspect token过期则清除introspect token
    if (currentTimestamp() > data.expire_at) {
        req.introspect = undefined
        return
    }

    req.introspect = { token: introspectToken, data }
}
