import { playerBindHandler } from '@controller/bind.controller'
import { bindHook } from '@plugin/hook/bind.hook'
import { sessionHook } from '@plugin/hook/session.hook'
import { playerBindRequestSchema } from '@schema/bind.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /bind/*
export const bindRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', bindHook)
    router.addHook('preHandler', sessionHook)
    router.post('/process-bind', { schema: { body: playerBindRequestSchema } }, playerBindHandler)
}
