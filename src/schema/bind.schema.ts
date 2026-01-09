import { z } from 'zod'

export const playerBindSchema = z.object({
    type: z.enum(['new', 'existing']),

    player: z.object({
        uuid: z.string(),
        name: z.string()
    }),

    args: z
        .object({
            new: z
                .object({
                    email: z.email(),
                    password: z.string(),
                    OTP: z.string().optional()
                })
                .optional(),
            existing: z
                .object({
                    identifier: z.string(),
                    password: z.string()
                })
                .optional()
        })
        .optional()
})
export type PlayerBind = z.infer<typeof playerBindSchema>

export type PlayerBindArgs = PlayerBind['args']
export type PlayerBindInfo = PlayerBind['player']
