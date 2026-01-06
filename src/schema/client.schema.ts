import z from 'zod'

export const introspectExchangeSchema = z.object({
    session_token: z.string(),
    client_name: z.string(),
    client_redirect: z.url(),
    profile_id: z.string().optional(),

    need_ticket: z.boolean().default(false)
})

export type IntrospectExchange = z.infer<typeof introspectExchangeSchema>
