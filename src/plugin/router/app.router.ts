import {
    appIntrospectRedeemHandler,
    InitializeAppTicketHandler,
    RedeemAppTicketHandler
} from '@controller/app.controller'
import { introspectRotateHandler } from '@controller/introspect.controller'
import { appHook } from '@plugin/hook/app.hook'
import { introspectHook } from '@plugin/hook/introspect.hook'
import { appInitializeTicketRequestSchema, appRedeemTicketRequestSchema } from '@schema/app.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /app/*
export const appRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', appHook)
    router.post('/ticket/generate', { schema: { body: appInitializeTicketRequestSchema } }, InitializeAppTicketHandler)
    router.post('/ticket/redeem', { schema: { body: appRedeemTicketRequestSchema } }, RedeemAppTicketHandler)

    // Introspect 相关操作
    router.addHook('preHandler', introspectHook)

    router.get('/introspect/redeem', appIntrospectRedeemHandler)
    router.get('/introspect/rotate', introspectRotateHandler)
}
