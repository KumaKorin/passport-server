import {
    changePrimaryProfileHandler,
    fetchProfileHandler,
    fetchProfileListHandler
} from '@controller/profile.controller'
import { sessionHook } from '@plugin/hook/session.hook'
import { profileChangePrimary } from '@schema/profile.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /profile/*
export const profileRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.addHook('preHandler', sessionHook)

    router.get('/list', fetchProfileListHandler)
    router.get('/id/:profile_id', fetchProfileHandler)

    router.patch('/set-primary', { schema: { body: profileChangePrimary } }, changePrimaryProfileHandler)
}
