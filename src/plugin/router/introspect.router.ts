import { introspectReadHandler, introspectRotateHandler } from '@controller/introspect.legacy.controller'
import { introspectHook } from '@plugin/hook/introspect.hook'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /introspect/*
export const introspectRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    // 该 Hook 会在 req 对象上挂载 req.introspect 属性
    router.addHook('preHandler', introspectHook)

    router.get('/read', introspectReadHandler)
    router.get('/rotate', introspectRotateHandler)
}
