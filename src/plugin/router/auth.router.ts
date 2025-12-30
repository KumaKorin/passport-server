import { loginRequestHandler, registrationRequestsHandler } from '@controller/auth.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { userLoginSchema, userRegistrationSchema } from '@schema/auth.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

export const authRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', sessionHook)
    router.post('/register', { schema: { body: userRegistrationSchema } }, registrationRequestsHandler)
    router.post('/login', { schema: { body: userLoginSchema } }, loginRequestHandler)

    //TODO: 用Session 换取 introspect Token 的接口 + Controller
}
