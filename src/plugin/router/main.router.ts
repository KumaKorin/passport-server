import { authRouter } from '@plugin/router/auth.router'
import { bindRouter } from '@plugin/router/bind.router'
import { clientRouter } from '@plugin/router/client.router'
import { introspectRouter } from '@plugin/router/introspect.router'
import { profileRouter } from '@plugin/router/profile.router'
import { verifierRouter } from '@plugin/router/verifier.router'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'

// Router: /api/v1/*
export const mainRouter = (app: FastifyInstance, _options: FastifyPluginOptions) => {
    app.register(
        (v1) => {
            v1.register(verifierRouter, { prefix: '/verifier' })
            v1.register(authRouter, { prefix: '/auth' })
            v1.register(introspectRouter, { prefix: '/introspect' })
            v1.register(clientRouter, { prefix: '/client' })
            v1.register(bindRouter, { prefix: '/bind' })
            v1.register(profileRouter, { prefix: '/profile' })
        },
        { prefix: '/api/v1' }
    )

    app.setErrorHandler(async (error: Error & { statusCode?: number; status?: number }, _request, reply) => {
        const rawCode = error.statusCode ?? error.status
        const normalizedCode = rawCode && rawCode >= 400 && rawCode < 500 ? 400 : rawCode && rawCode >= 500 ? 500 : 500
        const message = normalizedCode === 400 ? 'Bad Request' : 'Internal Server Error'

        logger.error('router/error', 'Unhandled error', {
            rawCode,
            normalizedCode,
            message: error.message
        })

        return reply.status(normalizedCode).send(structuredResponse(false, normalizedCode as 400 | 500, message))
    })
}
