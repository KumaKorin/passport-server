import { findIntrospectToken, revokeIntrospectToken } from '@service/introspect.legacy.service'
import { signatureService } from '@service/signature.service'
import { currentTimestamp, parseTo, structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

interface IntrospectHeader {
    'x-miaomc-introspect': string
    'x-miaomc-client-name': string
    'x-miaomc-client-hash': string
    'x-miaomc-client-expires': number
}

export const introspectHook = async (req: FastifyRequest<{ Headers: IntrospectHeader }>, reply: FastifyReply) => {
    logger.debug('hook/introspect', 'Introspect hook triggered', { url: req.url, method: req.method })

    if (!req.headers['x-miaomc-introspect']) {
        req.introspect = undefined
        return
    }

    const introspectToken = req.headers['x-miaomc-introspect']
    const clientName = req.headers['x-miaomc-client-name']
    const clientHash = req.headers['x-miaomc-client-hash']
    const parsedExpires = parseTo<number>('number', req.headers['x-miaomc-client-expires'])
    if (!parsedExpires.status || parsedExpires.data === undefined) {
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    const clientExpires = parsedExpires.data as number

    if (!clientName || !clientHash || !clientExpires || clientExpires < currentTimestamp()) {
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    const calcHashResult = await signatureService.verifyIntrospectRequest(
        clientName,
        clientExpires,
        introspectToken,
        clientHash
    )
    if (!calcHashResult.status || calcHashResult.code !== 200) {
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    // Introspect Token 状态获取
    const { status, data } = await findIntrospectToken(introspectToken)

    // 若获取失败或无数据则清除 Introspect Token
    if (!status || !data) {
        revokeIntrospectToken(introspectToken)
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    // 如果introspect token过期则清除introspect token
    if (currentTimestamp() > data.expire_at) {
        revokeIntrospectToken(introspectToken)
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    req.introspect = { token: introspectToken, data }
}
