import {
    appIntrospectRedeemHandler,
    appPairwiseResolveMaskHandler,
    createAppHandler,
    InitializeAppTicketHandler,
    listAppHandler,
    readAppTicketHandler,
    RedeemAppTicketHandler
} from '@controller/app.controller'
import { introspectRotateHandler } from '@controller/introspect.controller'
import { appHook } from '@plugin/hook/app.hook'
import { introspectHook } from '@plugin/hook/introspect.hook'
import { sessionHook } from '@plugin/hook/session.hook'
import {
    appCreateRequestSchema,
    appInitializeTicketRequestSchema,
    appPairwiseResolveMaskRequestSchema,
    appReadTicketQuerySchema,
    appRedeemTicketRequestSchema
} from '@schema/app.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /app/*
export const appRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    // session 相关路由
    router.register(async (router) => {
        router.addHook('preHandler', sessionHook)
        router.get('/read-ticket', { schema: { querystring: appReadTicketQuerySchema } }, readAppTicketHandler)
        router.post('/create', { schema: { body: appCreateRequestSchema } }, createAppHandler)
        router.get('/list', listAppHandler)
    })

    // app ticket 需要 app hook 的相关路由
    router.register(async (router) => {
        router.addHook('preHandler', appHook)
        router.post(
            '/ticket/generate',
            { schema: { body: appInitializeTicketRequestSchema } },
            InitializeAppTicketHandler
        )
        router.post('/ticket/redeem', { schema: { body: appRedeemTicketRequestSchema } }, RedeemAppTicketHandler)
        router.get(
            '/pairwise/resolve-email',
            { schema: { querystring: appPairwiseResolveMaskRequestSchema } },
            appPairwiseResolveMaskHandler
        )
    })

    // introspect 相关路由
    router.register(async (router) => {
        router.addHook('preHandler', appHook)
        router.addHook('preHandler', introspectHook)
        router.get('/introspect/redeem', appIntrospectRedeemHandler)
        router.get('/introspect/rotate', introspectRotateHandler)
    })
}
