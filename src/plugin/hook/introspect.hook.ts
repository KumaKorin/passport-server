import { verifyAppSignature } from '@service/apps.service'
import { AuditService } from '@service/audit.service'
import { findIntrospect, revokeIntrospect } from '@service/introspect.service'
import { PassportGuard } from '@service/passportguard.service'
import { convertToNumber, currentTimestamp, structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

interface IntrospectHeader {
    'x-miaomc-introspect': string
    'x-miaomc-app-id': string
    'x-miaomc-app-nonce': string
    'x-miaomc-signature-expired-at': string
    'x-miaomc-signature': string
}

export const introspectHook = async (req: FastifyRequest<{ Headers: IntrospectHeader }>, reply: FastifyReply) => {
    logger.debug('hook/introspect', 'Introspect hook triggered', { url: req.url, method: req.method })

    if (!req.headers['x-miaomc-introspect']) {
        req.introspect = undefined
        return
    }

    const introspectToken = req.headers['x-miaomc-introspect']
    const appId = req.headers['x-miaomc-app-id']
    const appNonce = req.headers['x-miaomc-app-nonce']
    const expiredAt = req.headers['x-miaomc-signature-expired-at']
    const signature = req.headers['x-miaomc-signature']

    if (!appId || !appNonce || !expiredAt || !signature) {
        return reply.code(400).send(structuredResponse(false, 400, 'Missing required app authentication headers'))
    }

    const expiredAtNum = convertToNumber(expiredAt)

    if (expiredAtNum === null) return reply.code(400).send(structuredResponse(false, 400, 'Invalid expiredAt header'))

    if (expiredAtNum - currentTimestamp() > 60 * 60)
        return reply.code(400).send(structuredResponse(false, 400, 'ExpiredAt value is too far in the future'))

    // 允许 60 秒的时钟偏差容忍
    if (expiredAtNum < currentTimestamp() - 60)
        return reply.code(400).send(structuredResponse(false, 400, 'Signature expired'))

    if (appNonce.length > 256 || signature.length > 256)
        return reply.code(400).send(structuredResponse(false, 400, 'Nonce or signature value is too long'))

    const verifyResult = await verifyAppSignature({ appId, appNonce, expiredAt: expiredAtNum }, signature)
    if (!verifyResult.status) return reply.code(401).send(structuredResponse(false, 401, 'Invalid Signature'))

    // Introspect Token 状态获取
    const { status, data } = await findIntrospect(introspectToken)

    // 若获取失败或无数据则清除 Introspect Token
    if (!status || !data) {
        await revokeIntrospect(introspectToken)
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    // 判断 app ID 是否一致
    if (data.appId !== appId) {
        AuditService.recordSecurityLog({
            action: 'security.dangerouslyRequest.app.introspectNotGenerateByThisApp',
            details: { appId }
        })
        PassportGuard.count('app.introspect.unmatchedAppId')
        return reply.code(400).send(structuredResponse(false, 400, 'App ID mismatch'))
    }

    // 如果introspect token过期则清除introspect token
    if (currentTimestamp() > data.expiredAt) {
        await revokeIntrospect(introspectToken)
        return reply.code(400).send(structuredResponse(false, 400, 'Invalid arguments'))
    }

    req.app = { id: appId }
    req.introspect = { token: introspectToken, data }
}

// introspectRotateHandler
