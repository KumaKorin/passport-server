import { z } from 'zod'

export const VerifierSchema = z.object({
    data: z.string(),
    hash: z.string()
})

export type VerifierQuery = z.infer<typeof VerifierSchema>
