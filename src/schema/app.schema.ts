import z from 'zod'

export const appInitializeTicketRequestSchema = z.object({
    redirect_url: z.url()
})

export type AppInitializeTicketRequest = z.infer<typeof appInitializeTicketRequestSchema>

export const appRedeemTicketRequestSchema = z.object({
    ticket: z.string()
})

export type AppRedeemTicketRequest = z.infer<typeof appRedeemTicketRequestSchema>

export const appIntrospectExchangeRequestSchema = z.object({
    session_token: z.string(),
    client_name: z.string(),
    client_redirect: z.url(),
    profile_id: z.string().optional(),

    need_ticket: z.boolean().default(false)
})

export type AppIntrospectExchangeRequest = z.infer<typeof appIntrospectExchangeRequestSchema>
