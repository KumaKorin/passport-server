import { authorizeApp, findApp, isProfileAuthorizedThisApp } from '@service/apps.service'
import { AuditService } from '@service/audit.service'
import { PassportGuard } from '@service/passportguard.service'
import { findProfile } from '@service/profile.service'
import { SessionData } from '@service/session.service'
import { structuredReturn } from '@util/common.util'
import { serviceErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export const processProfileAuthorizeApp = async (appId: string, profileId: string, sessionData: SessionData) => {
    logger.debug('processor/profile', 'Processing profile app authorization', {
        appId,
        profileId,
        userId: sessionData.userId
    })

    try {
        const checkIfAlreadyAuthorized = await isProfileAuthorizedThisApp(profileId, appId)
        if (!checkIfAlreadyAuthorized.status)
            return structuredReturn(false, checkIfAlreadyAuthorized.code, checkIfAlreadyAuthorized.message)

        if (checkIfAlreadyAuthorized.data?.authorized)
            return structuredReturn(true, 200, 'Profile is already authorized for this app')

        // 检查 App 是否存在
        const appCheckResult = await findApp('id', appId)
        if (!appCheckResult.status) return structuredReturn(false, appCheckResult.code, appCheckResult.message)

        if (!appCheckResult.data) return structuredReturn(false, 404, 'App not found')

        // 检查 Profile 是否存在以及是否属于当前用户
        const checkProfileResult = await findProfile(profileId)
        if (!checkProfileResult.status)
            return structuredReturn(false, checkProfileResult.code, checkProfileResult.message)
        if (!checkProfileResult.data) return structuredReturn(false, 404, 'Profile not found')
        if (checkProfileResult.data.userId !== sessionData.userId) {
            PassportGuard.count('user.profile.authorizeThatNotBelongToUser')
            AuditService.recordSecurityLog({
                action: 'security.dangerouslyRequest.user.profileThatNotBelongToUser',
                details: {
                    profileId,
                    userId: sessionData.userId
                }
            })
        }

        // 执行授权
        const authorizeResult = await authorizeApp('profile', profileId, appId)
        if (!authorizeResult.status) return structuredReturn(false, authorizeResult.code, authorizeResult.message)

        return structuredReturn(true, 200, 'Profile authorized for app successfully', authorizeResult.data)
    } catch (error) {
        return serviceErrorHandler(error, 'processor/profile', 'Error processing profile app authorization')
    }
}
