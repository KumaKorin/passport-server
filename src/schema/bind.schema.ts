import { emailInputSchema } from '@schema/common.schema'
import { z } from 'zod'

export const bindPlayerRequestSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('new'),
        player: z.object({
            uuid: z.uuid(),
            name: z.string().min(1).max(32)
        }),
        args: z.object({
            email: emailInputSchema,
            password: z.string().min(8).max(64),
            OTP: z.string().max(16).optional()
        })
    }),
    z.object({
        type: z.literal('existing'),
        player: z.object({
            uuid: z.uuid(),
            name: z.string().min(1).max(32)
        }),
        args: z.object({
            identifier: z.string().trim().min(1).max(64),
            password: z.string().min(8).max(64)
        })
    })
])

export type BindPlayerRequest = z.infer<typeof bindPlayerRequestSchema>
