import { z } from 'zod'

export const verifierQuerySchema = z.object({
    data: z.string(),
    hash: z.string()
})

export type VerifierQuery = z.infer<typeof verifierQuerySchema>
