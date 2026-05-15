import { verifyRequestHandler } from '@controller/verifier.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { verifierQuerySchema } from '@schema/verifier.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /verifier/*
export const verifierRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', sessionHook)

    router.get('', { schema: { querystring: verifierQuerySchema } }, verifyRequestHandler)
    // router.post('/conflict', { schema: { body: VerifierConflictSchema } }, verifierConflictHandler)
}
