import { z } from 'zod'

export const bindPlayerRequestSchema = z.discriminatedUnion('type', [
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

export type BindPlayerRequest = z.infer<typeof bindPlayerRequestSchema>

export type BindPlayerArgs = BindPlayerRequest['args']
export type BindPlayerInfo = BindPlayerRequest['player']

export const bindPlayerContextSchema = z.object({
    bindToken: z.string()
})

export type BindPlayerContext = z.infer<typeof bindPlayerContextSchema>
