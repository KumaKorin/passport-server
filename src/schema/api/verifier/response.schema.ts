import z from 'zod'

export const VerifierActions = {
    Login: 'login',
    ResetPassword: 'reset_password',
    BindPlayer: 'bind_player',
    Conflict: 'conflict'
} as const

// ============================================================
// GET /api/v1/verifier
// ============================================================

const verifierPayloadSchema = z
    .object({
        token_uuid: z.string().optional(),
        player_name: z.string(),
        player_uuid: z.string(),
        action: z.string(),
        expire_at: z.union([z.number(), z.string()]),

        // next 为 bind_player 时下发
        bind_token: z.string().optional(),

        // next 为 login 时下发
        session: z.string().optional()
    })
    .catchall(z.unknown())

export const verifierResponseSchema = z.object({
    next: z.enum(VerifierActions),
    payload: verifierPayloadSchema
})

export type VerifierResponse = z.infer<typeof verifierResponseSchema>
export type VerifierPayload = z.infer<typeof verifierPayloadSchema>
