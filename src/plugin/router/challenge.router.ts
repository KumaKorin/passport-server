import { getChallengeRequirement, verifyChallengeHandler } from '@controller/challenge.controller'
import { challengeAnswerRequestSchema } from '@schema/challenge.schema'
import { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { ZodTypeProvider } from 'fastify-type-provider-zod'

// Router: /challenge/*
export const challengeRouter = async (fastify: FastifyInstance, _options: FastifyPluginOptions) => {
    const router = fastify.withTypeProvider<ZodTypeProvider>()

    router.get('/', getChallengeRequirement)
    router.post('/', { schema: { body: challengeAnswerRequestSchema } }, verifyChallengeHandler)
}
