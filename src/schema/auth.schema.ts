import { z } from 'zod'

export const userRegistrationRequestSchema = z.object({
    data: z.object({
        username: z.string().optional(),
        email: z.email(),
        password: z.string()
    }),
    OTP: z.string().optional()
})

export type UserRegistrationRequest = z.infer<typeof userRegistrationRequestSchema>
export type UserRegistrationData = UserRegistrationRequest['data']

export const userLoginRequestSchema = z.object({
    identifier: z.string(),
    password: z.string()
})

export type UserLoginRequest = z.infer<typeof userLoginRequestSchema>

export const profileSelectRequestSchema = z.object({
    ticket: z.string(),
    profile_id: z.string()
})

export type ProfileSelectRequest = z.infer<typeof profileSelectRequestSchema>

export const userLogoutRequestSchema = z.object({
    all: z.boolean().optional()
})

export type UserLogoutRequest = z.infer<typeof userLogoutRequestSchema>

export const userSettingsRequestSchema = z
    .object({
        updates: z
            .object({
                email: z.email().optional(),
                password: z.string().optional(),
                display_name: z.string().min(1).optional()
            })
            .strict()
            .optional(),
        credentials: z
            .object({
                OTP: z.string().optional(),
                password: z.string().optional()
            })
            .optional()
    })
    .superRefine((data, ctx) => {
        const updateKeys = data.updates ? Object.values(data.updates).filter((v) => v !== undefined).length : 0

        const credentialKeys = data.credentials
            ? Object.values(data.credentials).filter((v) => v !== undefined).length
            : 0

        if (updateKeys === 0 && credentialKeys === 0) {
            ctx.addIssue({
                code: 'custom',
                message: 'At least one field must be provided'
            })
            return
        }

        if (updateKeys > 1) {
            ctx.addIssue({
                code: 'custom',
                message: 'Only one field can be updated at a time'
            })
        }
    })

export type UserSettingsRequest = z.infer<typeof userSettingsRequestSchema>

export const findPasswordRequestSchema = z.object({
    identifier: z.enum(['email', 'username']),
    value: z.string(),
    newPasswd: z.string(),
    OTP: z.string().optional()
})

export type FindPasswordRequest = z.infer<typeof findPasswordRequestSchema>
