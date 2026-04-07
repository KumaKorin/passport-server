import { fetchProfileHandler, fetchProfileListHandler } from '@controller/profile.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /profile/*
export const profileRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', sessionHook)

    router.get('/list', fetchProfileListHandler)
    router.get('/id/:profileId', fetchProfileHandler)
    //TODO：Set as primary、Delete profile 接口实现
}
