import { appIntrospectRedeemHandler, RedeemAppTicketHandler } from '@controller/app.controller'
import { introspectRotateHandler } from '@controller/introspect.controller'
import { appHook } from '@plugin/hook/app.hook'
import { introspectHook } from '@plugin/hook/introspect.hook'
import { introspectExchangeSchema } from '@schema/client.legacy.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'
import z from 'zod'

// Router: /app/*
export const appRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', appHook)
    router.post('/ticket/generate', { schema: { body: introspectExchangeSchema } }, appIntrospectRedeemHandler)
    router.post('/ticket/redeem', { schema: { body: { ticket: z.string() } } }, RedeemAppTicketHandler)

    // Introspect 相关操作
    router.addHook('preHandler', introspectHook)

    router.get('/introspect/redeem', appIntrospectRedeemHandler)
    router.get('/introspect/rotate', introspectRotateHandler)
}
