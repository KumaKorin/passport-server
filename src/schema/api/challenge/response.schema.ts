import z from 'zod'

// ============================================================
// GET /api/v1/challenge (Response)
// ============================================================

export const challengeRequirementResponseSchema = z.union([
    z.object({
        required: z.literal(false)
    }),
    z.object({
        required: z.literal(true),
        requirement: z.object({
            challenge_ticket: z.string(),
            difficulty: z.number(),
            expires_at: z.number()
        })
    })
])

export type ChallengeRequirementResponse = z.infer<typeof challengeRequirementResponseSchema>

// ============================================================
// POST /api/v1/challenge (Response)
// ============================================================

export const challengeVerifyResponseSchema = z.object({
    verified: z.literal(true),
    expired_at: z.number()
})

export type ChallengeVerifyResponse = z.infer<typeof challengeVerifyResponseSchema>
