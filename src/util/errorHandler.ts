import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client'
import { structuredResponse, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyReply } from 'fastify'

export const repoErrorHandler = (error: unknown, context: string, fallbackMessage: string) => {
    if (error instanceof PrismaClientKnownRequestError) {
        switch (error.code) {
            case 'P2025':
                logger.error(context, 'PrismaError: Resource not found', { code: 404 })
                return structuredReturn(false, 404, 'Resource not found')
            case 'P2002':
                logger.error(context, 'PrismaError: Unique constraint violation', { code: 409 })
                return structuredReturn(false, 409, `Unique constraint violation: ${error.meta?.target}`)
            default:
                logger.error(context, 'PrismaError: Unknown error', { code: error.code })
                return structuredReturn(false, 500, `Prisma error with code ${error.code}`)
        }
    }

    logger.error(context, `PrismaError: Unknown error: ${fallbackMessage}`, { code: 500, error })
    return structuredReturn(false, 500, fallbackMessage)
}

export const serviceErrorHandler = (error: unknown, context: string, fallbackMessage: string) => {
    logger.error(context, `ServiceError: ${fallbackMessage}`, { error })
    return structuredReturn(false, 500, fallbackMessage)
}

export const controllerErrorHandler = (
    error: unknown,
    context: string,
    fallbackMessage: string,
    reply: FastifyReply
) => {
    logger.error(context, `ControllerError: ${fallbackMessage}`, { error })
    const replyData = structuredResponse(false, 500, fallbackMessage || 'Internal server error')
    return reply.status(500).send(replyData)
}
