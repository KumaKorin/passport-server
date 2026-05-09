import z from 'zod'

export const generateTicketRequestSchema = z.object({
    redirect_url: z.url().optional()
})

export type GenerateTicketRequest = z.infer<typeof generateTicketRequestSchema>

export const ticketSchema = z.object({
    appId: z.string(),

    userId: z.string().optional(),
    profileId: z.string().optional(),
    introspectToken: z.string().optional(),

    redirectUrl: z.url().optional(),
    expireAt: z.number().int().positive()
})

export type TicketData = z.infer<typeof ticketSchema>
