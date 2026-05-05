import { cache } from '@repo/cache.repo'
import { AuditService } from '@service/audit.service'
import { findProfileWithPlayer } from '@service/profile.service'
import { findUser } from '@service/user.service'
import { currentTimestamp, generateHex, structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'

const SESSION_EXPIRE_SECONDS = (appConfig('SESSION_EXPIRE_DAYS', 'number', 30) as number) * 24 * 3600
const SESSION_ROTATE_SECONDS = (appConfig('SESSION_ROTATE_DAYS', 'number', 14) as number) * 24 * 3600

const SessionCacheKey = {
    sessionToken: (token: string) => `session:${token}`,
    userSessionMapping: (userId: string) => `user:${userId}:sessions`
}

export interface SessionData {
    userId: string
    username: string
    isPrimary: boolean
    createAt: number
    expireAt: number
    isRotate: boolean
    rotatedAt: number | null
    currentProfile?: {
        profileId: string
        isPrimary?: boolean
        associatedPlayer?: {
            playerId: string
            playerName: string
            playerRole: string
        }
    }
}

export const createSession = async (userId: string, isPrimary: boolean, profileId?: string) => {
    logger.debug('service/session', 'Creating session', { userId, isPrimary, profileId })

    const lockKey = `user:${userId}:session:lock:creating`
    try {
        const LockOperation = await cache.lock(lockKey, 60)
        if (!LockOperation)
            return structuredReturn(false, 429, 'Too many session creation attempts, please try again later')

        const current = currentTimestamp()
        const findUserResult = await findUser('id', userId)
        if (!findUserResult.status || !findUserResult.data) {
            return structuredReturn(
                false,
                findUserResult.code || 500,
                findUserResult.message || 'Failed to find user for session creation'
            )
        }

        const user = findUserResult.data
        let currentProfileData: SessionData['currentProfile'] | undefined = undefined
        if (profileId) {
            const findProfileResult = await findProfileWithPlayer(profileId)
            if (!findProfileResult.status || !findProfileResult.data) {
                return structuredReturn(
                    false,
                    findProfileResult.code || 500,
                    findProfileResult.message || 'Failed to find profile for session creation'
                )
            }

            // 一般情况下 Profile 必然关联 Player，数据一致性检查已在 profile 侧统一处理
            currentProfileData = {
                profileId: findProfileResult.data.id,
                isPrimary: findProfileResult.data.isPrimary,
                ...(findProfileResult.data.player && {
                    associatedPlayer: {
                        playerId: findProfileResult.data.player.id,
                        playerName: findProfileResult.data.player.playerName,
                        playerRole: findProfileResult.data.player.role
                    }
                })
            }
        }

        const sessionData: SessionData = {
            userId,
            username: user.username,
            isPrimary,
            createAt: current,
            expireAt: current + SESSION_EXPIRE_SECONDS,
            isRotate: false,
            rotatedAt: null,
            ...currentProfileData
        }

        for (let attempts = 0; attempts < 32; attempts++) {
            const { status, data: token } = generateHex(64)
            if (!status || !token) return structuredReturn(false, 500, 'Failed to generate session token')

            const sessionCacheKey = SessionCacheKey.sessionToken(token)

            const insertResult = await cache.insertCache(sessionCacheKey, sessionData, SESSION_EXPIRE_SECONDS, true)

            // 如果插入失败，可能是因为生成的 token 已经存在（虽然概率极低），继续尝试生成新的 token
            if (!insertResult) continue

            const sessionMappingCacheKey = SessionCacheKey.userSessionMapping(userId)
            await cache.setAdd(sessionMappingCacheKey, token, SESSION_EXPIRE_SECONDS)

            return structuredReturn(true, 200, 'Session created successfully', {
                token,
                expireAt: sessionData.expireAt
            })
        }

        // 审计操作 错误日志
        AuditService.recordAudit({
            action: 'system.process.error',
            details: {
                type: 'dataInconsistency',
                scope: 'service/session.createSession',
                errorMessage: 'Failed to create unique session token after multiple attempts',
                context: { userId, profileId: profileId || null }
            },
            userId,
            profileId
        })
        // 如果尝试多次后仍然无法生成唯一的 token，返回错误
        return structuredReturn(false, 500, 'Failed to create session after multiple attempts, please try again')
    } catch (err) {
        return serviceErrorHandler(err, 'service/session', 'Error creating session')
    } finally {
        await cache.unlock(lockKey)
    }
}

export const findSession = async (sessionToken: string) => {
    logger.debug('service/session', 'Finding session', { sessionToken })

    try {
        const current = currentTimestamp()
        const sessionCacheKey = SessionCacheKey.sessionToken(sessionToken)
        const findResult = await cache.readCache<SessionData>(sessionCacheKey)

        if (!findResult) return structuredReturn(false, 404, 'Session not found')

        if (findResult.expireAt < current) return structuredReturn(false, 401, 'Session has expired')

        let isNeedRotate = false
        // 如果 Session 需要
        if (findResult.expireAt - current < SESSION_ROTATE_SECONDS) isNeedRotate = true

        return structuredReturn(true, 200, 'Session found successfully', { ...findResult, needRotate: isNeedRotate })
    } catch (err) {
        return serviceErrorHandler(err, 'service/session', 'Error finding session')
    }
}

// TODO 等 Introspect Token 逻辑完成重构后，再完善 Session 的撤销和轮换功能，目前先保留接口定义，避免后续改动时遗漏接口设计

// export const revokeSession = async (sessionToken: string) => {
//     logger.debug('service/session', 'Revoking session', { sessionToken })

//     try {
//         const findResult = await findSession(sessionToken)
//         if (!findResult.status || !findResult.data) {
//             return structuredReturn(
//                 false,
//                 findResult.code || 500,
//                 findResult.message || 'Failed to find session for revocation'
//             )
//         }
//     } catch (err) {
//         return serviceErrorHandler(err, 'service/session', 'Error revoking session')
//     }
// }

// export const rotateSession = async (sessionToken: string) => {
//     logger.debug('service/session', 'Rotating session', { sessionToken })

//     const lockKey = `session:${sessionToken}:lock:rotating`
//     try {
//         const lockOperation = await cache.lock(lockKey, 30)
//         if (!lockOperation) return structuredReturn(false, 429, 'Session rotation is already in progress. Please wait.')

//         const findResult = await findSession(sessionToken)
//         if (!findResult.status || !findResult.data) {
//             return structuredReturn(
//                 false,
//                 findResult.code || 500,
//                 findResult.message || 'Failed to find session for rotation'
//             )
//         }

//         const sessionData = findResult.data

//         if (sessionData.createAt + SESSION_ROTATE_SECONDS > currentTimestamp()) {
//             return structuredReturn(false, 400, 'Session does not meet rotation requirements')
//         }

//         if (sessionData.isRotate) {
//             // 审计操作
//             AuditService.recordAudit({
//                 action: 'system.dangerousRequest.rotateSessionRepeatedly',
//                 details: { userId: sessionData.userId },
//                 userId: sessionData.userId
//             })

//             // 轮换过的 Session 不允许再次轮换，使用 Guard 计数操作
//             PassportGuard.evaluate('session.rotate')

//             return structuredReturn(false, 400, 'Session has already been rotated once and cannot be rotated again')
//         }

//         // 轮换逻辑开始

//         // 第一步：创建一个新的 Session
//         const createResult = await createSession(
//             sessionData.userId,
//             sessionData.isPrimary,
//             sessionData.currentProfile?.profileId
//         )
//         if (!createResult.status || !createResult.data)
//             return structuredReturn(
//                 false,
//                 createResult.code || 500,
//                 createResult.message || 'Failed to create new session during rotation'
//             )

//         const newSessionToken = createResult.data.token

//         // 第二步：将旧 Session 下的 Introspect Token 移动到新的 Session 下
//     } catch (err) {
//         return serviceErrorHandler(err, 'service/session', 'Error rotating session')
//     } finally {
//         await cache.unlock(lockKey)
//     }
// }
