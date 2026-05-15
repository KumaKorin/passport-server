import { SecurityAuditAction, SecurityAuditDetail } from '@passport-types/audit.type'
import { db } from '@repo/index.repo'
import { logger } from '@util/logger.util'

export const insertSecurityAuditLog = async <A extends SecurityAuditAction>(
    action: A,
    details: SecurityAuditDetail<A>,
    ipAddress?: string,
    userAgent?: string,
    requestId?: string
): Promise<void> => {
    logger.debug('repo/security-audit', 'Inserting security audit log', { action, ipAddress })

    try {
        await db.securityAuditLog.create({
            data: {
                action,
                details,
                ipAddress,
                userAgent,
                requestId
            }
        })
    } catch (err) {
        logger.error('repo/security-audit', 'Error inserting security audit log', err)
    }
}
