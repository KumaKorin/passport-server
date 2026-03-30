import { insertAuditLog, readAuditLogByPlayer, readAuditLogByUser, readAuditLogList } from '@repo/audit.repo'
import { AuditActionType } from 'src/types/audit.type'

interface AuditRecordData {
    action: AuditActionType
    details: object
    ipAddress?: string
    userAgent?: string
    userId?: string
    playerId?: string
}

class AuditServiceClass {
    async recordAudit(data: AuditRecordData): Promise<void> {
        await insertAuditLog(data.action, data.details, data.ipAddress, data.userAgent, data.userId, data.playerId)
    }

    async findAuditByUser(userId: string, offset: number = 0, limit: number = 10) {
        return await readAuditLogByUser(userId, offset, limit)
    }

    async findAuditByPlayer(playerId: string, offset: number = 0, limit: number = 10) {
        return await readAuditLogByPlayer(playerId, offset, limit)
    }

    async listAudits(offset: number = 0, limit: number = 10) {
        return await readAuditLogList(offset, limit)
    }
}

export const AuditService = new AuditServiceClass()
