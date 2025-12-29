import { verifyRequestHandler } from '@controller/verifier.controller'
import { VerifierSchema } from '@schema/verifier.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

export const verifierRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.get('/verifier', { schema: { querystring: VerifierSchema } }, verifyRequestHandler)
}
