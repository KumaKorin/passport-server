import { verifierController } from '@controller/verifier.controller'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'
import { VerifierSchema } from 'src/schema/verifier.schema'

export const verifierRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.get('/verifier', { schema: { querystring: VerifierSchema } }, verifierController)
}
