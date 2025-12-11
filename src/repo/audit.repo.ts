import { db } from '@repo/index.repo'
import { logger } from '@util/logger.util'

export const insertAuditLog = async (
    action: string,
    details: object,
    ipAddress?: string,
    userAgent?: string,
    userId?: string,
    playerId?: string
): Promise<void> => {
    logger.debug('repo/audit', 'Inserting audit log', { action, userId })

    try {
        if (!playerId) {
            await db.auditLog.create({
                data: {
                    action,
                    details,
                    ipAddress,
                    userAgent,
                    userId
                }
            })
        } else {
            await db.auditLog.create({
                data: {
                    action,
                    details,
                    ipAddress,
                    userAgent,
                    userId,
                    playerId
                }
            })
        }

        return
    } catch (err) {
        logger.error('repo/audit', 'Error inserting audit log', err)
        return
    }
}
