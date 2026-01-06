import { processUserLogin, processUserRegister } from '@processor/auth.processor'
import { UserLogin, UserRegistration } from '@schema/auth.schema'
import { AuditService } from '@service/audit.service'
import { checkPasswd } from '@service/passwd.service'
import { isEmail, structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const registrationRequestsHandler = async (
    req: FastifyRequest<{ Body: UserRegistration }>,
    reply: FastifyReply
) => {
    logger.debug('controller/auth', 'Received user registration request', {
        body: { ...req.body, data: { ...req.body.data, password: 'qwqawa' } }
    })
    try {
        const { username, email, password } = req.body.data
        if (!username || !email || !password)
            return reply.status(400).send(structuredResponse(false, 400, 'Missing required fields'))

        if (!(await checkPasswd(password)).status)
            return reply.status(400).send(structuredResponse(false, 400, 'Password is invalid'))

        if (!req.body.OTP) {
            const result = await processUserRegister(req.body.data)
            if (!result.status)
                return reply.status(400).send(structuredResponse(false, 400, result.message || 'Registration failed'))

            await AuditService.recordAudit({
                action: 'user_registration_initiated',
                details: { username, email },
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'] || 'unknown'
            })
            return reply
                .status(200)
                .send(structuredResponse(true, 200, 'Registration initiated, please verify OTP sent to your email'))
        }

        const result = await processUserRegister(req.body.data, req.body.OTP)
        if (!result.status || !result.data)
            return reply.status(400).send(structuredResponse(false, 400, result.message || 'OTP verification failed'))

        await AuditService.recordAudit({
            action: 'user_registration_successful',
            details: { username, email },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'] || 'unknown'
        })

        return reply.status(200).send(structuredResponse(true, 200, 'Registration and OTP verification successful'))
    } catch (error) {
        logger.error('controller/auth', 'Error processing user registration request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}

export const loginRequestHandler = async (req: FastifyRequest<{ Body: UserLogin }>, reply: FastifyReply) => {
    logger.debug('controller/auth', 'Received user login request', {
        body: { ...req.body, password: 'qwqawa' }
    })
    try {
        const { identifier, password } = req.body
        if (!identifier || !password)
            return reply.status(400).send(structuredResponse(false, 400, 'Missing required fields'))

        const isEmailFlag = isEmail(identifier).status

        const result = await processUserLogin(isEmailFlag ? 'email' : 'username', identifier, password)
        if (!result.status) {
            await AuditService.recordAudit({
                action: 'user_login_failed',
                details: { identifier },
                ipAddress: req.ip,
                userAgent: req.headers['user-agent'] || 'unknown'
            })
            return reply.status(400).send(structuredResponse(false, 400, 'Invalid password or user does not exist'))
        }

        await AuditService.recordAudit({
            action: 'user_login_successful',
            details: { identifier },
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'] || 'unknown'
        })
        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'Login successful', { introspect_token: result.data }))
    } catch (error) {
        logger.error('controller/auth', 'Error processing user login request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}

// TODO 未完成的函数：使用 Session 换取 Introspect Token
export const exchangeIntrospectTokenHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.info('controller/auth', 'Generate introspect token endpoint called', { url: req.url, method: req.method })

    const { token, data } = req.session || {}
    if (!token || !data) {
        reply.status(400).send(structuredResponse(false, 400, 'Invalid or missing session token'))
        return
    }

    try {
        // const exchangeResult = await processIntrospectTokenGenerationBySession(token)
        // if (!exchangeResult.status || !exchangeResult.data) {
        //     reply.status(500).send(structuredResponse(false, 500, 'Error generating introspect token'))
        //     return
        // }
        // reply.status(200).send(
        //     structuredResponse(true, 200, 'Introspect token generated successfully', {
        //         introspect: exchangeResult.data
        //     })
        // )
    } catch (error) {
        logger.error('controller/auth', 'Error in generate introspect token endpoint', { error })
        reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}
