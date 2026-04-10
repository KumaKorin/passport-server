import z from 'zod'

const profileItemSchema = z.object({
    uuid: z.string(),
    player_name: z.string(),
    role: z.string(),
    is_primary: z.boolean(),
    created_at: z.string(),
    status: z.string(),
    avatar: z.string().url()
})

export const profileListResponseSchema = z.object({
    profiles: z.array(profileItemSchema)
})

export type ProfileListResponse = z.infer<typeof profileListResponseSchema>

export const profileDetailResponseSchema = z.object({
    profileItemSchema
})

export type ProfileDetailResponse = z.infer<typeof profileDetailResponseSchema>
