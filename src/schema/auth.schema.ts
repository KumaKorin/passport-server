import { z } from 'zod'

export const userRegistrationSchema = z.object({
    data: z.object({
        username: z.string().optional(),
        email: z.email(),
        password: z.string()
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

export const userLogoutSchema = z.object({
    logoutAll: z.boolean().optional(),
    includeCurrent: z.boolean().optional()
})

export type UserLogout = z.infer<typeof userLogoutSchema>
