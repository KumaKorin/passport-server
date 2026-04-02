import { Prisma } from '@generated/prisma/client'
import { db } from '@repo/index.repo'
import { structuredReturn } from '@util/common.util'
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

export const readAuditLogList = async (offset: number = 0, limit: number = 10) => {
    logger.debug('repo/audit', 'Reading audit logs', { offset, limit })
    try {
        const auditLogs = await db.auditLog.findMany({
            skip: offset,
            take: limit
        })
        if (auditLogs.length < 1) return structuredReturn(true, 200, 'Empty audit logs', null)

        return structuredReturn(true, 200, 'Successfully read audit logs', auditLogs)
    } catch (err) {
        logger.error('repo/audit', 'Error when reading audit logs', err)
        return structuredReturn(false, 500, 'Error when reading audit logs')
    }
}

export const readAuditLog = async (
    identifier: 'player' | 'user',
    value: string,
    offset: number = 0,
    limit: number = 10
) => {
    logger.debug('repo/audit', 'Reading audit logs', { identifier, value, offset, limit })
    const whereField = { [identifier]: value } as unknown as Prisma.AuditLogWhereInput
    try {
        const auditLogs = await db.auditLog.findMany({
            where: {
                ...whereField
            },
            skip: offset,
            take: limit
        })
        if (auditLogs.length < 1) return structuredReturn(true, 200, 'Empty audit logs', null)

        return structuredReturn(true, 200, 'Successfully read audit logs', auditLogs)
    } catch (err) {
        logger.error('repo/audit', 'Error when reading audit logs', err)
        return structuredReturn(false, 500, 'Error when reading audit logs')
    }
}

export const readAuditLogByUser = async (userId: string, offset: number = 0, limit: number = 10) => {
    return readAuditLog('user', userId, offset, limit)
}

export const readAuditLogByPlayer = async (playerId: string, offset: number = 0, limit: number = 10) => {
    return readAuditLog('player', playerId, offset, limit)
}
