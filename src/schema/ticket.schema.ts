import z from 'zod'

export const generateTicketRequestSchema = z.object({
    redirect_url: z.url().optional()
})

export type GenerateTicketRequest = z.infer<typeof generateTicketRequestSchema>

export const ticketSchema = z.object({
    appId: z.string(),
    user_id: z.string().optional(),

    redirect_url: z.url().optional(),
    profile_id: z.string().optional(),
    expire_at: z.number().int().positive()
})

export type TicketData = z.infer<typeof ticketSchema>
