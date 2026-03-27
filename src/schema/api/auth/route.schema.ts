import z from 'zod'

export const authLoginSchema = z.object({
    user: {
        uid: z.string(),
        username: z.string(),
        email: z.string().email(),
        created_at: z.string(),
        last_login: z.string()
    },
    session: {
        expiresAt: z.string(),
        isPrimary: z.boolean(),
        profile: z
            .object({
                profile_uuid: z.string(),
                profile_name: z.string(),
                profile_scope: z.array(z.string()),
                is_primary: z.boolean()
            })
            .optional()
    }
})

export const authLoginResponseSchema = z.object({
    logout_all: z.boolean().optional()
})
