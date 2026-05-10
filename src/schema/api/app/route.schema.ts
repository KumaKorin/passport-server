import { ticketSchema } from '@schema/ticket.schema'
import z from 'zod'

export const appInitializeTicketRouteResponseSchema = z.object({
    ticket: z.string()
})

export type AppInitializeTicketRouteResponse = z.infer<typeof appInitializeTicketRouteResponseSchema>

export const appRedeemTicketRouteResponseSchema = z.object(ticketSchema)

export type AppRedeemTicketRouteResponse = z.infer<typeof appRedeemTicketRouteResponseSchema>
