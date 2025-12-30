import { authRouter } from '@plugin/router/auth.router'
import { introspectRouter } from '@plugin/router/introspect.router'
import { verifierRouter } from '@plugin/router/verifier.router'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'

export const mainRouter = (app: FastifyInstance, _options: FastifyPluginOptions) => {
    app.register(
        (api_v1) => {
            api_v1.register(verifierRouter)
            api_v1.register(authRouter, { prefix: '/auth' })
            api_v1.register(introspectRouter, { prefix: '/introspect' })
        },
        { prefix: '/api/v1' }
    )
}
