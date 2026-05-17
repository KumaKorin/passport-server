import z from 'zod'

export const ticketGenerateRequestSchema = z.object({
    redirect_url: z.url().optional()
})

export type TicketGenerateRequest = z.infer<typeof ticketGenerateRequestSchema>

export const ticketSchema = z.object({
    appId: z.string(),

    userId: z.string().optional(),
    profileId: z.string().optional(),
    introspectToken: z.string().optional(),

    redirectUrl: z.url().optional(),
    expireAt: z.number().int().positive(),

    // ticket 是否能够被赎回 ，这里主要是为了确保 Ticket 已经在逻辑中 得到 更新
    isProcessed: z.boolean(),
    allowRedeem: z.boolean(),

    redeemedAt: z.number().int().positive().optional()
})

export type TicketData = z.infer<typeof ticketSchema>
