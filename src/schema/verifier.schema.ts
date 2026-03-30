import { z } from 'zod'

export const VerifierSchema = z.object({
    data: z.string(),
    hash: z.string()
})

export type VerifierQuery = z.infer<typeof VerifierSchema>

export const VerifierConflictSchema = z.object({
    resolveMethod: z.enum(['replace', 'skip']),
    newSession: z.string()
})

export type VerifierConflictRequest = z.infer<typeof VerifierConflictSchema>
