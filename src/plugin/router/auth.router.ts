import {
    checkIfLoginHandler,
    fetchCurrentProfileHandler,
    loginHandler,
    logoutHandler,
    registrationHandler,
    updateUserHandler,
    userFindPasswdHandler
} from '@controller/auth.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { userLoginSchema, userLogoutSchema, userRegistrationSchema, userSettingsSchema } from '@schema/auth.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /auth/*
export const authRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    // 该 Hook 会在 req 对象上挂载 req.session 属性
    router.addHook('preHandler', sessionHook)

    router.post('/register', { schema: { body: userRegistrationSchema } }, registrationHandler)
    router.post('/login', { schema: { body: userLoginSchema } }, loginHandler)

    router.post('/logout', { schema: { body: userLogoutSchema } }, logoutHandler)
    router.get('/logout', logoutHandler)

    // TODO: 需要添加权限验证，确保用户只能访问自己的资料
    router.get('/me', fetchCurrentProfileHandler)
    router.get('/check', checkIfLoginHandler)

    router.patch('/settings', { schema: { body: userSettingsSchema } }, updateUserHandler)
    router.patch('/find-password', userFindPasswdHandler)
}
