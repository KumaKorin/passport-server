import { getChallengeRequirement, verifyChallengeHandler } from '@controller/challenge.controller'
import { challengeAnswerRequestSchema } from '@schema/challenge.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /challenge/*
export const challengeRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    // challenge 接口自身不走 challenge 校验
    router.register(async (router) => {
        router.addHook('onRequest', async (req) => {
            req.challenge = { enabled: false }
        })

        router.get('/', getChallengeRequirement)
        router.post('/', { schema: { body: challengeAnswerRequestSchema } }, verifyChallengeHandler)
    })
}
