import { z } from 'zod'

export const playerBindSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('new'),
        player: z.object({
            uuid: z.string(),
            name: z.string()
        }),
        args: z.object({
            email: z.email(),
            password: z.string(),
            OTP: z.string().optional()
        })
    }),
    z.object({
        type: z.literal('existing'),
        player: z.object({
            uuid: z.string(),
            name: z.string()
        }),
        args: z.object({
            identifier: z.string(),
            password: z.string()
        })
    })
])

export type PlayerBind = z.infer<typeof playerBindSchema>

export type PlayerBindArgs = PlayerBind['args']
export type PlayerBindInfo = PlayerBind['player']

export const PlayerBindContextSchema = z.object({
    bindToken: z.string()
})

export type PlayerBindContext = z.infer<typeof PlayerBindContextSchema>
