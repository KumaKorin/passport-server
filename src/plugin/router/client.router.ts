import { introspectExchangeHandler } from '@controller/client.controller'
import { clientHook } from '@plugin/hook/client.hook'
import { introspectExchangeSchema } from '@schema/client.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

export const clientRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', clientHook)
    router.post('/token/exchange', { schema: { body: introspectExchangeSchema } }, introspectExchangeHandler)
}
