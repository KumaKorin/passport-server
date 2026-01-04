import { z } from 'zod'

export const userRegistrationSchema = z.object({
    data: z.object({
        username: z.string().min(3).max(32),
        email: z.email(),
        password: z.string().min(8).max(64)
    }),
    OTP: z.string().optional()
})

export type UserRegistration = z.infer<typeof userRegistrationSchema>
export type UserRegistrationData = UserRegistration['data']

export const userLoginSchema = z.object({
    identifier: z.string(),
    password: z.string()
})

export type UserLogin = z.infer<typeof userLoginSchema>

export const exchangeIntrospectTokenSchema = z.object({
    session: z.string(),
    profile_id: z.string().optional(),

    client_info: z
        .object({
            redirect_url: z.url().optional(),
            client_name: z.string()
        })
        .optional(),

    need_ticket: z.boolean().optional(),
    need_verify: z.boolean().optional()
})

export type ExchangeIntrospectToken = z.infer<typeof exchangeIntrospectTokenSchema>
