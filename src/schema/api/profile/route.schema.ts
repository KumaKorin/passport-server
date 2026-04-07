import z from 'zod'

export const listProfileRouteSchema = z
    .object({
        uuid: z.string(),
        player_name: z.string(),
        role: z.enum(['user', 'admin']),
        is_primary: z.boolean(),
        created_at: z.date()
    })
    .array()

export type ListProfileResponseData = z.infer<typeof listProfileRouteSchema>
