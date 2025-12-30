import { introspectHandler, introspectRotateHandler } from '@controller/introspect.controller'
import { introspectHook } from '@plugin/hook/introspect.hook'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

export const introspectRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', introspectHook)
    router.get('/', introspectHandler)
    router.get('/rotate', introspectRotateHandler)
}
