import { cache } from '@repo/cache.repo'
import { TicketData } from '@schema/ticket.schema'
import { findApp } from '@service/apps.service'
import { findTicket, generateTicket, revokeTicket } from '@service/ticket.service'
import { currentTimestamp, structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export const processAppTicketInitialization = async (appId: string, redirectUrl: string) => {
    logger.debug('processor/app', 'Initializing app ticket', { appId })

    try {
        // 获取 App 信息
        const findAppResult = await findApp('id', appId)
        if (!findAppResult.status || !findAppResult.data) {
            logger.warn('processor/app', 'App not found during ticket initialization', { appId })
            return structuredReturn(false, findAppResult.code, findAppResult.message)
        }

        const expireAt = Date.now() + 15 * 60 * 1000 // Ticket 有效期为 15 分钟

        const ticketData = {
            appId,
            expireAt,
            redirectUrl,
            isProcessed: false,
            allowRedeem: false
        } satisfies TicketData

        const ticketCreateResult = await generateTicket(ticketData)
        if (!ticketCreateResult.status || !ticketCreateResult.data) {
            logger.error('processor/app', 'Failed to generate ticket', { appId, error: ticketCreateResult })
            return structuredReturn(false, ticketCreateResult.code, 'Failed to generate ticket')
        }

        logger.info('processor/app', 'App ticket initialized successfully', { appId, ticket: ticketCreateResult.data })

        return structuredReturn(true, 200, 'Ticket initialized successfully', { ticket: ticketCreateResult.data })
    } catch (error) {
        return serviceErrorHandler(error, 'processor/app', 'Error initializing app ticket')
    }
}

export const processAppTicketRedemption = async (ticket: string, appId: string) => {
    logger.debug('processor/app', 'Redeeming app ticket', { appId, ticket })
    // 防止并发和重复兑换，锁定 Ticket Redemption 过程
    const lockKey = `app:${appId}:ticket:${ticket}:lock`
    try {
        const lockResult = await cache.lock(lockKey, 30)
        if (!lockResult) {
            logger.warn('processor/app', 'Ticket redemption is currently being processed by another request', {
                appId,
                ticket
            })
            return structuredReturn(
                false,
                429,
                'Ticket redemption is currently being processed. Please try again later.'
            )
        }
        const current = currentTimestamp()
        const findTicketResult = await findTicket(ticket)
        if (!findTicketResult.status || !findTicketResult.data) {
            logger.warn('processor/app', 'Ticket not found during redemption', { appId, ticket })
            return structuredReturn(false, findTicketResult.code, findTicketResult.message)
        }

        const ticketData = findTicketResult.data

        // 理论上，这段逻辑不会触发，因为 findTicket 已经验证了，但是此处保留冗余
        if (current > ticketData.expireAt) {
            logger.warn('processor/app', 'Ticket has expired during redemption', { appId, ticket })
            return structuredReturn(false, 410, 'Ticket has expired')
        }

        if (ticketData.appId !== appId) {
            logger.warn('processor/app', 'Ticket does not belong to the specified app', { appId, ticket })
            return structuredReturn(false, 403, 'Ticket does not belong to the specified app')
        }

        if (!ticketData.allowRedeem || !ticketData.isProcessed) {
            logger.warn('processor/app', 'Ticket is not ready for redemption', {
                appId,
                ticket,
                allowRedeem: ticketData.allowRedeem,
                isProcessed: ticketData.isProcessed
            })
            return structuredReturn(false, 400, 'Ticket is not ready for redemption')
        }

        const revokeTicketResult = await revokeTicket(ticket)
        if (!revokeTicketResult.status) {
            logger.error('processor/app', 'Failed to revoke ticket', { appId, ticket, error: revokeTicketResult })
            return structuredReturn(false, 500, 'Failed to redeem ticket')
        }

        return structuredReturn(true, 200, 'Ticket redeemed successfully', { ticketData })
    } catch (error) {
        return serviceErrorHandler(error, 'processor/app', 'Error redeeming app ticket')
    } finally {
        await cache.unlock(lockKey)
    }
}
