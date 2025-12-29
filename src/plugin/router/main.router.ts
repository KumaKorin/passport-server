import { verifierRouter } from '@plugin/router/verifier.router'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'

export const mainRouter = (app: FastifyInstance, _options: FastifyPluginOptions) => {
    app.register(
        (api_v1) => {
            api_v1.register(verifierRouter)
        },
        { prefix: '/api/v1' }
    )
}
