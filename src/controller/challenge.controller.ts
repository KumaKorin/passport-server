import { ChallengeAnswerRequest } from '@schema/challenge.schema'
import { createChallenge, verifyChallenge as verifyChallengeAnswer } from '@service/challenge.service'
import { RiskyLevel, riskyLevel } from '@service/passportguard.service'
import { structuredResponse } from '@util/common.util'
import { clearSecureCookie, readSecureCookie, setSecureCookie, SetSecureCookieConfig } from '@util/cookie.util'
import { controllerErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const getChallengeRequirement = async (req: FastifyRequest, reply: FastifyReply) => {
    try {
        let currentRiskyLevel: RiskyLevel | undefined = undefined
        const guardState = req.passportGuard

        if (guardState) currentRiskyLevel = guardState.level
        else currentRiskyLevel = riskyLevel.LOW

        const challengeMapping = {
            [riskyLevel.LOW]: { difficult: 2, expiresInSeconds: 30 },
            [riskyLevel.MEDIUM]: { difficult: 3, expiresInSeconds: 30 },
            [riskyLevel.HIGH]: { difficult: 4, expiresInSeconds: 30 },
            [riskyLevel.CRITICAL]: { difficult: 5, expiresInSeconds: 30 }
        }

        if (currentRiskyLevel === riskyLevel.NONE)
            return reply.send(structuredResponse(true, 200, 'No challenge required', { required: false }))

        // 创建挑战并返回挑战信息
        const challengeRequirement = challengeMapping[currentRiskyLevel]
        const createChallengeResult = await createChallenge(
            challengeRequirement.difficult,
            challengeRequirement.expiresInSeconds
        )
        if (!createChallengeResult.status || !createChallengeResult.data)
            return reply.status(500).send(structuredResponse(false, 500, 'Error creating challenge requirement'))

        const cookieOptions = {
            name: 'passport-challenge-ticket',
            value: createChallengeResult.data.ticket,
            maxAgeSec: 60
        } satisfies SetSecureCookieConfig

        setSecureCookie(reply, cookieOptions)

        return reply.send(
            structuredResponse(true, 200, 'Challenge required', {
                required: true,
                requirement: {
                    difficult: challengeRequirement.difficult,
                    expiresAt: createChallengeResult.data.expiredAt
                }
            })
        )
    } catch (error) {
        return controllerErrorHandler(
            error,
            'controller/challenge',
            'Error processing challenge requirement request',
            reply
        )
    }
}

export const verifyChallengeHandler = async (
    req: FastifyRequest<{ Body: ChallengeAnswerRequest }>,
    reply: FastifyReply
) => {
    if (!req.body || !req.body.answer)
        return reply.status(400).send(structuredResponse(false, 400, 'Challenge answer is required'))

    try {
        const challengeTicket = readSecureCookie(req, 'passport-challenge-ticket')
        if (!challengeTicket)
            return reply.status(400).send(structuredResponse(false, 400, 'Challenge ticket not found or expired'))

        const answer = Number(req.body.answer)
        if (isNaN(answer))
            return reply.status(400).send(structuredResponse(false, 400, 'Challenge answer must be a number'))

        const verifyResult = await verifyChallengeAnswer(challengeTicket, answer, req.ip)
        if (!verifyResult.status || !verifyResult.data) {
            logger.warn('controller/challenge', 'Challenge verification failed', {
                code: verifyResult.code,
                message: verifyResult.message
            })
            return reply
                .status(verifyResult.code || 400)
                .send(structuredResponse(false, verifyResult.code || 400, verifyResult.message))
        }

        // 验证成功，下发 passKey cookie
        setSecureCookie(reply, {
            name: 'passport-challenge-passkey',
            value: verifyResult.data.passKey,
            maxAgeSec: 600
        })

        // 清除已消费的 challenge ticket cookie
        clearSecureCookie(reply, { name: 'passport-challenge-ticket' })

        return reply.send(
            structuredResponse(true, 200, 'Challenge verified successfully', {
                verified: true,
                expiredAt: verifyResult.data.expiredAt
            })
        )
    } catch (error) {
        return controllerErrorHandler(
            error,
            'controller/challenge',
            'Error processing challenge verification request',
            reply
        )
    }
}
