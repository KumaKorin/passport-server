import { loginRequestHandler, registrationRequestsHandler } from '@controller/auth.controller'
import { userLoginSchema, userRegistrationSchema } from '@schema/auth.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

export const authRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.post('/register', { schema: { body: userRegistrationSchema } }, registrationRequestsHandler)
    router.post('/login', { schema: { body: userLoginSchema } }, loginRequestHandler)
}
