import { z } from 'zod'

// ============================================================
// POST /api/v1/challenge (Request Body)
// ============================================================

export const challengeAnswerRequestSchema = z.object({
    answer: z.number()
})

export type ChallengeAnswerRequest = z.infer<typeof challengeAnswerRequestSchema>
