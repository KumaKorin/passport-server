import { db } from '@repo/index.repo'
import { omitDeepKeys, structuredReturn } from '@util/common.util'
import { repoErrorHandler } from '@util/errorHandler'
import { logger } from '@util/logger.util'

export interface InsertAppParams {
    appName: string
    appDescription: string
    appIconURL: string
    secret: string
    createdByUserId?: string
    appURL?: string
}

export const insertApp = async (params: InsertAppParams) => {
    logger.debug('repo/apps', 'Inserting app', { ...params })

    try {
        const app = await db.app.create({
            data: {
                name: params.appName,
                description: params.appDescription,
                appIconURL: params.appIconURL,
                createdByUserId: params.createdByUserId || 'system',
                appURL: params.appURL,
                secret: params.secret
            }
        })

        return structuredReturn(true, 200, 'App inserted successfully', app)
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error inserting app')
    }
}

export const readApp = async (identifier: 'id' | 'name', value: string) => {
    logger.debug('repo/apps', 'Reading app', { identifier, value })

    const whereField = { [identifier]: value, deletedAt: null }
    try {
        const app = await db.app.findFirst({
            where: {
                ...whereField,
                deletedAt: null
            }
        })
        if (!app) return structuredReturn(false, 404, 'App not found')

        return structuredReturn(true, 200, 'App found successfully', app)
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error reading app')
    }
}

export const readAppList = async (offset: number = 0, limit: number = 10) => {
    logger.debug('repo/apps', 'Reading app list', { offset, limit })
    try {
        const apps = await db.app.findMany({
            where: {
                deletedAt: null
            },
            skip: offset,
            take: limit
        })
        if (apps.length < 1) return structuredReturn(true, 200, 'Empty app list', [])

        const safeApps = omitDeepKeys(apps, ['secret'])

        return structuredReturn(true, 200, 'Successfully read app list', safeApps)
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error reading app list')
    }
}

export interface UpdateAppParams {
    appName?: string
    appDescription?: string | null
    appIconURL?: string | null
    secret?: string
    createdByUserId?: string
    appURL?: string | null
}

export const updateApp = async (id: string, patch: UpdateAppParams) => {
    logger.debug('repo/apps', 'Updating app', { id, ...patch })

    if (Object.keys(patch).length === 0) return structuredReturn(false, 400, 'No parameters provided')

    const dataToUpdate = Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== null && value !== undefined)
    ) satisfies UpdateAppParams

    try {
        const app = await db.app.update({
            where: {
                id
            },
            data: {
                ...dataToUpdate
            }
        })

        return structuredReturn(true, 200, 'App updated successfully', app)
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error updating app')
    }
}

export const deleteApp = async (identifier: 'id', value: string) => {
    logger.debug('repo/apps', 'Deleting app', { identifier, value })

    try {
        const deleteResult = await db.app.update({
            where: {
                id: value,
                deletedAt: null
            },
            data: {
                status: 'DELETED',
                deletedAt: new Date()
            }
        })

        if (!deleteResult) return structuredReturn(false, 500, 'Error deleting app')

        return structuredReturn(true, 200, 'App deleted successfully')
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error deleting app')
    }
}

export const isUserAuthorized = async (userId: string, appId: string) => {
    logger.debug('repo/apps', 'Checking if user is authorized for app', { userId, appId })
    try {
        const userAuth = await db.userAuthorizedApp.findUnique({
            where: {
                userId_appId: {
                    userId,
                    appId
                }
            }
        })

        return structuredReturn(true, 200, 'Authorization check completed', {
            authorized: !!userAuth
        })
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error checking user authorization for app')
    }
}

export const isProfileAuthorized = async (profileId: string, appId: string) => {
    logger.debug('repo/apps', 'Checking if profile is authorized for app', { profileId, appId })
    try {
        const profileAuth = await db.profileAuthorizedApp.findUnique({
            where: {
                profileId_appId: {
                    profileId,
                    appId
                }
            }
        })

        return structuredReturn(true, 200, 'Authorization check completed', {
            authorized: !!profileAuth
        })
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error checking profile authorization for app')
    }
}

export const deleteUserAuthorizations = async (userId: string, appId: string) => {
    logger.debug('repo/apps', 'Deleting user authorizations for user', { userId, appId })
    try {
        await db.userAuthorizedApp.delete({
            where: {
                userId_appId: {
                    userId,
                    appId
                }
            }
        })

        return structuredReturn(true, 200, 'User authorizations deleted successfully')
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error deleting user authorizations for user')
    }
}

export const deleteProfileAuthorizations = async (profileId: string, appId: string) => {
    logger.debug('repo/apps', 'Deleting profile authorizations for profile', { profileId, appId })
    try {
        await db.profileAuthorizedApp.delete({
            where: {
                profileId_appId: {
                    profileId,
                    appId
                }
            }
        })

        return structuredReturn(true, 200, 'Profile authorizations deleted successfully')
    } catch (error) {
        return repoErrorHandler(error, 'repo/apps', 'Error deleting profile authorizations for profile')
    }
}
