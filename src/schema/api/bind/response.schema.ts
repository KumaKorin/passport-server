import z from 'zod'

// ============================================================
// POST /api/v1/bind/process-bind
// ============================================================

const bindUserSchema = z.object({
    id: z.string(),
    email: z.email(),
    username: z.string(),
    global_role: z.string(),
    created_at: z.date(),
    updated_at: z.date(),
    last_login_at: z.date().nullable()
})

const bindProfileSchema = z.object({
    id: z.string(),
    status: z.string(),
    user_id: z.string(),
    player_id: z.string().nullable(),
    is_primary: z.boolean(),
    created_at: z.date()
})

export const bindProcessBindResponseSchema = z.object({
    user: bindUserSchema.optional(),
    profile: bindProfileSchema.optional()
})

export type BindProcessBindResponse = z.infer<typeof bindProcessBindResponseSchema>
