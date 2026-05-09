import { AuditService } from '@service/audit.service'
import { PassportGuard } from '@service/passportguard.service'
import { findProfileWithPlayer } from '@service/profile.service'
import { createSession } from '@service/session.service'
import { findUser } from '@service/user.service'
import { structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export const processSessionGeneration = async (identifier: 'email' | 'username' | 'profileId', value: string) => {
    logger.debug('processor/session', 'Processing session generation', { identifier })
    let isPrimary: boolean
    let userId: string

    try {
        if (identifier === 'profileId') {
            // 通过 profileId 生成 Session 的流程
            const findResult = await findProfileWithPlayer(value)
            if (!findResult.status || !findResult.data) {
                // PassportGuard 计数操作
                void PassportGuard.count('session.generate.failed')

                // 审计操作 system.user.session.generate.failed
                AuditService.recordAudit({
                    action: 'system.user.session.generate.failed',
                    details: {
                        identifier: `${identifier}:${value}`,
                        errorReason: findResult.message || 'profile_not_found'
                    },
                    profileId: value
                })
                return structuredReturn(false, findResult.code || 404, findResult.message || 'Profile not found')
            }

            if (!findResult.data.player) {
                return structuredReturn(
                    false,
                    500,
                    'Data inconsistency: profile found but associated player data is missing - please contact support'
                )
            }

            isPrimary = findResult.data.isPrimary
            userId = findResult.data.userId

            PassportGuard.count('session.generate.attempt')
            const evaluateResult = await PassportGuard.evaluateAction('session.generate.attempt')
            if (!evaluateResult.allowed)
                return structuredReturn(false, 429, 'Too many session generation attempts. Please try again later.')

            const generateResult = await createSession('id', userId, isPrimary, findResult.data.id)
            if (!generateResult.status || !generateResult.data) {
                void PassportGuard.count('session.generate.failed')
                AuditService.recordAudit({
                    action: 'system.user.session.generate.failed',
                    details: { identifier, errorReason: generateResult.message || 'session_generation_failed' },
                    profileId: value,
                    userId
                })
                return structuredReturn(
                    false,
                    generateResult.code || 500,
                    generateResult.message || 'Failed to generate session'
                )
            }

            return structuredReturn(true, 200, 'Session generated successfully', generateResult.data)
        } else {
            // 通过 email 或 username 生成 Session 的流程
            const findResult = await findUser(identifier, value)
            if (!findResult.status || !findResult.data) {
                // PassportGuard 计数操作
                PassportGuard.count('session.generate.failed')

                // 审计操作 system.user.session.generate.failed
                AuditService.recordAudit({
                    action: 'system.user.session.generate.failed',
                    details: {
                        identifier: `${identifier}:${value}`,
                        errorReason: findResult.message || 'user_not_found'
                    },
                    userId: identifier === 'email' ? undefined : value
                })
                return structuredReturn(false, findResult.code || 404, findResult.message || 'User not found')
            }

            userId = findResult.data.id
            isPrimary = true

            PassportGuard.count('session.generate.attempt')
            const evaluateResult = await PassportGuard.evaluateAction('session.generate.attempt')
            if (!evaluateResult.allowed)
                return structuredReturn(false, 429, 'Too many session generation attempts. Please try again later.')

            const generateResult = await createSession('id', userId, isPrimary)
            if (!generateResult.status || !generateResult.data) {
                PassportGuard.count('session.generate.failed')
                AuditService.recordAudit({
                    action: 'system.user.session.generate.failed',
                    details: { identifier, errorReason: generateResult.message || 'session_generation_failed' },
                    userId
                })
                return structuredReturn(
                    false,
                    generateResult.code || 500,
                    generateResult.message || 'Failed to generate session'
                )
            }

            return structuredReturn(true, 200, 'Session generated successfully', generateResult.data)
        }
    } catch (error) {
        AuditService.recordAudit({
            action: 'system.user.session.generate.failed',
            details: { identifier, errorReason: error instanceof Error ? error.message : 'Unknown error' },
            profileId: identifier === 'profileId' ? value : undefined,
            userId: identifier === 'profileId' ? undefined : value
        })
        return serviceErrorHandler(error, 'processor/session', 'Error processing session generation')
    }
}
