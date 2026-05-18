import { Profile } from '@generated/prisma/browser'
import { ProfileChangePrimaryRequest, ProfileIdParams } from '@schema/profile.schema'
import { PassportGuard } from '@service/passportguard.service'
import { findProfileListByUser, findProfileWithPlayer, transferPrimaryProfile } from '@service/profile.service'
import { omitDeepKeys, structuredResponse } from '@util/common.util'
import { controllerErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'
import { FastifyReply, FastifyRequest } from 'fastify'

export const fetchProfileHandler = async (req: FastifyRequest<{ Params: ProfileIdParams }>, reply: FastifyReply) => {
    logger.debug('controller/profile', 'Received profile fetch request', req.session?.token?.slice(-4))

    const { session } = req
    if (!session || !session.data) return reply.status(401).send(structuredResponse(false, 401, 'Request Unauthorized'))

    if (!req.params.profile_id)
        return reply.status(400).send(structuredResponse(false, 400, 'Invalid Request: Missing profile ID'))

    const profileId = req.params.profile_id
    try {
        const findResult = await findProfileWithPlayer(profileId)
        if (!findResult.status || !findResult.data)
            return reply
                .status(findResult.code || 500)
                .send(structuredResponse(false, findResult.code || 500, 'Failed to fetch profile'))

        if (findResult.data.userId !== session.data.userId) {
            PassportGuard.count('user.profile.readThatNotBelongToUser')
            return reply.status(403).send(structuredResponse(false, 403, 'Forbidden: Profile does not belong to user'))
        }

        const excluded = ['updatedAt', 'deletedAt'] as const satisfies readonly (keyof Profile)[]
        const safeProfile = omitDeepKeys(findResult.data, excluded)
        return reply.send(structuredResponse(true, 200, 'Profile fetched successfully', safeProfile))
    } catch (error) {
        return controllerErrorHandler(error, 'controller/profile', 'Error processing profile fetch request', reply)
    }
}

export const fetchProfileListHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    logger.debug('controller/profile', 'Received profile list fetch request', req.session?.token?.slice(-4))

    const { session } = req
    if (!session || !session.data) return reply.status(401).send(structuredResponse(false, 401, 'Request Unauthorized'))

    const userId = session.data.userId

    try {
        const findResult = await findProfileListByUser(userId)
        if (!findResult.status || !findResult.data)
            return reply
                .status(findResult.code || 500)
                .send(structuredResponse(false, findResult.code || 500, 'Failed to fetch profile list'))

        const excluded = ['updatedAt', 'deletedAt'] as const satisfies readonly (keyof Profile)[]
        const safeProfiles = findResult.data.map((profile) => omitDeepKeys(profile, excluded))

        return reply.send(structuredResponse(true, 200, 'Profile list fetched successfully', safeProfiles))
    } catch (error) {
        return controllerErrorHandler(error, 'controller/profile', 'Error processing profile list fetch request', reply)
    }
}

export const changePrimaryProfileHandler = async (
    req: FastifyRequest<{ Body: ProfileChangePrimaryRequest }>,
    reply: FastifyReply
) => {
    logger.debug('controller/profile', 'Received change primary profile request', req.session?.token.slice(-4))

    const { session } = req
    if (!session || !session.data) return reply.status(401).send(structuredResponse(false, 401, 'Request Unauthorized'))

    const userId = session.data.userId
    const profileId = req.body.profile_id

    if (!profileId) return reply.status(400).send(structuredResponse(false, 400, 'Invalid Request: Missing profile ID'))

    try {
        const changeResult = await transferPrimaryProfile(userId, profileId)
        if (!changeResult.status || !changeResult.data)
            return reply
                .status(changeResult.code || 500)
                .send(
                    structuredResponse(
                        false,
                        changeResult.code || 500,
                        changeResult.message || 'Failed to change primary profile'
                    )
                )

        return reply.send(structuredResponse(true, 200, 'Primary profile changed successfully'))
    } catch (error) {
        return controllerErrorHandler(
            error,
            'controller/profile',
            'Error processing change primary profile request',
            reply
        )
    }
}

// Todo: 明天完成这个接口，当 Select Ticket 时，检测当前 Profile 是否首选给了 App 如果没有则跳转到授权界面，让用户选择授权后，再继续完成 Select Ticket 的流程
// export const authorizeAppWithProfileHandler = async (
//     req: FastifyRequest<{ Body: AppAuthorizeRequest }>,
//     reply: FastifyReply
// ) => {
//     logger.debug('controller/profile', 'Received app authorization request', req.session?.token.slice(-4))
// }
