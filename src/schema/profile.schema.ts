import z from 'zod'

export const profileIdParamsSchema = z.object({
    profile_id: z.string()
})

export type ProfileIdParams = z.infer<typeof profileIdParamsSchema>

export const profileChangePrimaryRequestSchema = z.object({
    profile_id: z.string()
})

export type ProfileChangePrimaryRequest = z.infer<typeof profileChangePrimaryRequestSchema>
