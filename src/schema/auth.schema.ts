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

export const profileSelectRequestSchema = z.object({
    profile_id: z.string()
})

export type ProfileSelectRequest = z.infer<typeof profileSelectRequestSchema>
