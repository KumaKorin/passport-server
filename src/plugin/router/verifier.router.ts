import { verifierConflictHandler, verifyRequestHandler } from '@controller/verifier.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { VerifierConflictSchema, VerifierSchema } from '@schema/verifier.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /verifier/*
export const verifierRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', sessionHook)

    router.get('', { schema: { querystring: VerifierSchema } }, verifyRequestHandler)
    router.post('/conflict', { schema: { body: VerifierConflictSchema } }, verifierConflictHandler)
}
