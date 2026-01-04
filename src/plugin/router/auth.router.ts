import {
    exchangeIntrospectTokenHandler,
    loginRequestHandler,
    registrationRequestsHandler
} from '@controller/auth.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { exchangeIntrospectTokenSchema, userLoginSchema, userRegistrationSchema } from '@schema/auth.schema'
import { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

export const authRouter: FastifyPluginAsync = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    // 该 Hook 会在 req 对象上挂载 req.session 属性
    router.addHook('preHandler', sessionHook)

    router.post('/register', { schema: { body: userRegistrationSchema } }, registrationRequestsHandler)
    router.post('/login', { schema: { body: userLoginSchema } }, loginRequestHandler)

    //TODO: 用Session 换取 introspect Token 的接口 + Controller
    //TODO: Ticket flow 逻辑待完成
    //TODO： 暂时搁置因为要期末考试
    router.post('/exchange', { schema: { body: exchangeIntrospectTokenSchema } }, exchangeIntrospectTokenHandler)
    // 以ticket 换取 introspect token
    // router.post('/ticket/exchange')
    // 前端选择 profile 接口
    // router.post('/profile/select')
}
