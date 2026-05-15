import z from 'zod'

// ============================================================
// POST /api/v1/app/ticket/generate
// ============================================================

export const appGenerateTicketResponseSchema = z.object({
    ticket: z.string()
})

export type AppGenerateTicketResponse = z.infer<typeof appGenerateTicketResponseSchema>

// ============================================================
// POST /api/v1/app/ticket/redeem
// ============================================================

export const appRedeemTicketResponseSchema = z.object({
    ticket_data: z.object({
        app_id: z.string(),
        user_id: z.string().optional(),
        profile_id: z.string().optional(),
        introspect_token: z.string().optional(),
        redirect_url: z.string().optional(),
        expire_at: z.number(),
        is_processed: z.boolean(),
        allow_redeem: z.boolean(),
        redeemed_at: z.number().optional()
    })
})

export type AppRedeemTicketResponse = z.infer<typeof appRedeemTicketResponseSchema>

// ============================================================
// GET /api/v1/app/introspect/redeem
// ============================================================

export const appIntrospectRedeemResponseSchema = z.object({
    introspect_data: z.object({
        app_id: z.string(),
        user_id: z.string(),
        profile_id: z.string(),
        pairwised: z.boolean(),
        profile_name: z.string(),
        profile_role: z.string(),
        masked_email: z.string().optional(),
        created_at: z.number(),
        expired_at: z.number(),
        is_rotate: z.boolean(),
        rotated_at: z.number().nullable()
    })
})

export type AppIntrospectRedeemResponse = z.infer<typeof appIntrospectRedeemResponseSchema>

// ============================================================
// GET /api/v1/app/introspect/rotate
// ============================================================

export const appIntrospectRotateResponseSchema = z.object({
    introspect_token: z.string()
})

export type AppIntrospectRotateResponse = z.infer<typeof appIntrospectRotateResponseSchema>
