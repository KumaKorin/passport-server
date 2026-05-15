import { z } from 'zod'

export const verifierQuerySchema = z.object({
    data: z.string(),
    hash: z.string()
})

export type VerifierQuery = z.infer<typeof verifierQuerySchema>

export const verifierConflictRequestSchema = z.object({
    resolveMethod: z.enum(['replace', 'skip']),
    newSession: z.string()
})

export type VerifierConflictRequest = z.infer<typeof verifierConflictRequestSchema>
