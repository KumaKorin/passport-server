import { processUserLogin, processUserRegister } from '@processor/auth.processor'
import { processProfileSelect } from '@processor/auth.processor'
import { ProfileSelectRequest, UserLogin, UserRegistration } from '@schema/auth.schema'
import { AuditService } from '@service/audit.service'
import { checkPasswd } from '@service/passwd.service'
import { findPlayerByUser } from '@service/player.service'
import { findTicket } from '@service/ticket.service'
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

export const fetchUserProfilesHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('controller/auth', 'Received fetch user profiles request')
    if (!req.session?.data.user_id) return reply.status(400).send(structuredResponse(false, 400, 'Unauthorized'))
    try {
        const userId = req.session?.data.user_id
        if (!userId) return reply.status(401).send(structuredResponse(false, 400, 'Unauthorized'))

        const readResult = await findPlayerByUser(userId)
        if (!readResult.status)
            return reply.status(500).send(structuredResponse(false, 500, 'Error fetching user profiles'))

        return reply
            .status(200)
            .send(structuredResponse(true, 200, 'User profiles fetched successfully', readResult.data))
    } catch (error) {
        logger.error('controller/auth', 'Error processing fetch user profiles request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}

export const profileSelectHandler = async (
    req: FastifyRequest<{ Body: ProfileSelectRequest; Querystring: { ticket: string } }>,
    reply: FastifyReply
) => {
    logger.debug('controller/auth', 'Received profile selection request', { body: req.body })
    if (!req.session?.data.user_id) return reply.status(400).send(structuredResponse(false, 400, 'Unauthorized'))
    if (!req.query.ticket || !req.body.profile_id)
        return reply.status(400).send(structuredResponse(false, 400, 'Missing required fields'))

    const { profile_id: profileId } = req.body
    const { ticket } = req.query

    try {
        const ticketInfo = await findTicket(ticket)
        if (!ticketInfo.status || !ticketInfo.data)
            return reply.status(400).send(structuredResponse(false, 400, 'Invalid ticket'))

        if (ticketInfo.data.user_id !== req.session?.data.user_id)
            return reply.status(400).send(structuredResponse(false, 400, 'Ticket does not belong to user'))

        const processResult = await processProfileSelect(profileId, ticket, req.session.token)
        if (!processResult.status) return reply.code(500).send(structuredResponse(false, 500, 'Internal Server Error'))

        const redirect = ticketInfo.data.redirect_url || undefined
        const code = redirect ? 300 : 200
        const data = redirect ? { redirect_to: redirect } : undefined

        reply.setCookie('miaomc-global-role', profileId, {
            path: '/',
            sameSite: 'lax',
            httpOnly: false,
            secure: true,
            maxAge: 3600
        })
        return reply.status(code).send(structuredResponse(true, code, 'Profile selected successfully', data))
    } catch (error) {
        logger.error('controller/auth', 'Error processing profile selection request', error)
        return reply.status(500).send(structuredResponse(false, 500, 'Internal Server Error'))
    }
}
