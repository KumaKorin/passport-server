import z from 'zod'

export const bindRouteSchema = z.object({
    user: z.object({
        uid: z.string(),
        username: z.string()
    }),
    player: z.object({
        player_uuid: z.string(),
        player_name: z.string()
    })
})

export type BindResponseData = z.infer<typeof bindRouteSchema>
