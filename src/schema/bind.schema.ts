import { z } from 'zod'

export const playerBindRequestSchema = z.discriminatedUnion('type', [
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

export type PlayerBindRequest = z.infer<typeof playerBindRequestSchema>

export type PlayerBindArgs = PlayerBindRequest['args']
export type PlayerBindInfo = PlayerBindRequest['player']

export const playerBindContextSchema = z.object({
    bindToken: z.string()
})

export type PlayerBindContext = z.infer<typeof playerBindContextSchema>
