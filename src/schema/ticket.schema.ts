import z from 'zod'

export const generateTicketRequestSchema = z.object({
    redirect_url: z.url().optional()
})

export type GenerateTicketRequest = z.infer<typeof generateTicketRequestSchema>

export const ticketSchema = z.object({
    client_name: z.string(),
    redirect_url: z.url().optional(),
    user_id: z.string().optional(),
    profile_id: z.string().optional(),
    expire_at: z.number().int().positive(),
    introspect_token: z.string().optional()
})

export type TicketData = z.infer<typeof ticketSchema>
