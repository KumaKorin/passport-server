import { buildCacheKey } from '@passport-types/cache.type'
import * as appRepo from '@repo/app.repo'
import { cache } from '@repo/cache.repo'
import * as appService from '@service/app.service'
import { currentTimestamp, structuredReturn } from '@util/common.util'
import { lockOperation, unlockOperation } from '@util/lock.util'

jest.mock('@repo/app.repo', () => ({
    areProfilesAuthorized: jest.fn(),
    batchDeleteConsentsByApp: jest.fn(),
    batchReadProfileAuthorizedAppsList: jest.fn(),
    deleteApp: jest.fn(),
    deleteProfileAuthorizations: jest.fn(),
    deleteUserAuthorizations: jest.fn(),
    insertApp: jest.fn(),
    insertProfileAuthorization: jest.fn(),
    insertUserAuthorization: jest.fn(),
    isProfileAuthorized: jest.fn(),
    isUserAuthorized: jest.fn(),
    readApp: jest.fn(),
    readAppList: jest.fn(),
    readAppListByUser: jest.fn(),
    readProfileAuthorizedAppsList: jest.fn(),
    readUserAuthorizedApps: jest.fn(),
    updateApp: jest.fn()
}))

jest.mock('@repo/cache.repo', () => ({
    cache: {
        readCache: jest.fn(),
        insertCache: jest.fn(),
        updateCache: jest.fn(),
        removeCache: jest.fn(),
        lockNonce: jest.fn()
    }
}))

jest.mock('@repo/pairwise.repo', () => ({
    batchDeletePairwiseByApp: jest.fn()
}))

jest.mock('@service/audit.service', () => ({
    AuditService: {
        recordAudit: jest.fn(),
        recordSecurityLog: jest.fn()
    }
}))

jest.mock('@util/lock.util', () => ({
    lockOperation: jest.fn(),
    unlockOperation: jest.fn()
}))

jest.mock('@util/logger.util', () => ({
    logger: {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }
}))

jest.mock('@util/common.util', () => {
    const actual = jest.requireActual('@util/common.util')
    return {
        ...actual,
        currentTimestamp: jest.fn()
    }
})

const mockedAppRepo = appRepo as jest.Mocked<typeof appRepo>
const mockedCache = cache as jest.Mocked<typeof cache>
const mockCurrentTimestamp = currentTimestamp as jest.MockedFunction<typeof currentTimestamp>
const mockLockOperation = lockOperation as jest.MockedFunction<typeof lockOperation>
const mockUnlockOperation = unlockOperation as jest.MockedFunction<typeof unlockOperation>

describe('app.service', () => {
    beforeEach(() => {
        jest.resetAllMocks()
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    describe('isSubjectAuthorizedThisApp', () => {
        const appId = 'app-1'
        const subjectId = 'user-1'
        const authCacheKey = buildCacheKey('app.subjectAuthorized', {
            appId,
            subjectType: 'user',
            subjectId
        })
        const revokedAllAtKey = buildCacheKey('app.oauth.revokedAllAt', { appId })

        it('falls back to DB and returns authorized=true when stale cache is invalidated after re-authorization', async () => {
            mockedCache.readCache.mockImplementation(async (key: string) => {
                if (key === authCacheKey) return { authorized: true, consentAt: 1000 }
                if (key === revokedAllAtKey) return 2000
                return null
            })
            mockedCache.removeCache.mockResolvedValueOnce(true)
            mockCurrentTimestamp.mockReturnValue(3000)
            mockedAppRepo.isUserAuthorized.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { authorized: true })
            )
            mockedCache.insertCache.mockResolvedValueOnce(true)

            const result = await appService.isSubjectAuthorizedThisApp(appId, 'user', subjectId)

            expect(result).toEqual(
                structuredReturn(true, 200, 'Subject authorization check completed', { authorized: true })
            )
            expect(mockedCache.removeCache).toHaveBeenCalledWith(authCacheKey)
            expect(mockedAppRepo.isUserAuthorized).toHaveBeenCalledWith(subjectId, appId)
            expect(mockedCache.insertCache).toHaveBeenCalledWith(
                authCacheKey,
                { authorized: true, consentAt: 3000 },
                30 * 60
            )
        })

        it('falls back to DB and returns authorized=false when revoked and not re-authorized', async () => {
            mockedCache.readCache.mockImplementation(async (key: string) => {
                if (key === authCacheKey) return { authorized: true, consentAt: 1000 }
                if (key === revokedAllAtKey) return 2000
                return null
            })
            mockedCache.removeCache.mockResolvedValueOnce(true)
            mockCurrentTimestamp.mockReturnValue(3000)
            mockedAppRepo.isUserAuthorized.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { authorized: false })
            )

            const result = await appService.isSubjectAuthorizedThisApp(appId, 'user', subjectId)

            expect(result).toEqual(
                structuredReturn(true, 200, 'Subject authorization check completed', { authorized: false })
            )
            expect(mockedCache.removeCache).toHaveBeenCalledWith(authCacheKey)
            expect(mockedAppRepo.isUserAuthorized).toHaveBeenCalledWith(subjectId, appId)
            expect(mockedCache.insertCache).not.toHaveBeenCalled()
        })

        it('invalidates cache when revokedAllAt equals cached consentAt', async () => {
            mockedCache.readCache.mockImplementation(async (key: string) => {
                if (key === authCacheKey) return { authorized: true, consentAt: 2000 }
                if (key === revokedAllAtKey) return 2000
                return null
            })
            mockedCache.removeCache.mockResolvedValueOnce(true)
            mockCurrentTimestamp.mockReturnValue(2005)
            mockedAppRepo.isUserAuthorized.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { authorized: false })
            )

            const result = await appService.isSubjectAuthorizedThisApp(appId, 'user', subjectId)

            expect(result).toEqual(
                structuredReturn(true, 200, 'Subject authorization check completed', { authorized: false })
            )
            expect(mockedCache.removeCache).toHaveBeenCalledWith(authCacheKey)
            expect(mockedAppRepo.isUserAuthorized).toHaveBeenCalledWith(subjectId, appId)
        })

        it('returns authorized=true from cache without querying DB when consentAt is newer than revokedAllAt', async () => {
            mockedCache.readCache.mockImplementation(async (key: string) => {
                if (key === authCacheKey) return { authorized: true, consentAt: 3000 }
                if (key === revokedAllAtKey) return 2000
                return null
            })

            const result = await appService.isSubjectAuthorizedThisApp(appId, 'user', subjectId)

            expect(result).toEqual(
                structuredReturn(true, 200, 'Subject authorization check completed', { authorized: true })
            )
            expect(mockedCache.removeCache).not.toHaveBeenCalled()
            expect(mockedAppRepo.isUserAuthorized).not.toHaveBeenCalled()
        })
    })

    describe('authorizeApp', () => {
        it('removes stale subjectAuthorized cache after authorizing a user', async () => {
            const appId = 'app-1'
            const userId = 'user-1'
            const authCacheKey = buildCacheKey('app.subjectAuthorized', {
                appId,
                subjectType: 'user',
                subjectId: userId
            })

            mockedAppRepo.readApp.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', { id: appId } as never))
            mockedAppRepo.isUserAuthorized.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { authorized: false })
            )
            mockedAppRepo.insertUserAuthorization.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockedCache.removeCache.mockResolvedValueOnce(true)

            const result = await appService.authorizeApp('user', userId, appId)

            expect(result).toEqual(structuredReturn(true, 200, 'App authorized successfully'))
            expect(mockedCache.removeCache).toHaveBeenCalledWith(authCacheKey)
        })

        it('removes stale subjectAuthorized cache after authorizing a profile', async () => {
            const appId = 'app-1'
            const profileId = 'profile-1'
            const authCacheKey = buildCacheKey('app.subjectAuthorized', {
                appId,
                subjectType: 'profile',
                subjectId: profileId
            })

            mockedAppRepo.readApp.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', { id: appId } as never))
            mockedAppRepo.isProfileAuthorized.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { authorized: false })
            )
            mockedAppRepo.insertProfileAuthorization.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockedCache.removeCache.mockResolvedValueOnce(true)

            const result = await appService.authorizeApp('profile', profileId, appId)

            expect(result).toEqual(structuredReturn(true, 200, 'App authorized successfully'))
            expect(mockedCache.removeCache).toHaveBeenCalledWith(authCacheKey)
        })
    })

    describe('editApp', () => {
        it('deletes consents in DB before recording revokedAllAt timestamp when scopes change', async () => {
            const appId = 'app-1'
            const callOrder: string[] = []

            mockLockOperation.mockResolvedValueOnce(structuredReturn(true, 200, 'locked'))
            mockUnlockOperation.mockResolvedValueOnce(structuredReturn(true, 200, 'unlocked'))
            mockedAppRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: appId,
                    status: 'active',
                    subjectType: 'user',
                    scopes: ['passport:identity:none']
                } as never)
            )
            mockedAppRepo.updateApp.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockedAppRepo.batchDeleteConsentsByApp.mockImplementationOnce(async () => {
                callOrder.push('batchDeleteConsentsByApp')
                return structuredReturn(true, 200, 'ok', { deleted: 1 })
            })
            mockCurrentTimestamp.mockReturnValue(2500)
            mockedCache.insertCache.mockImplementationOnce(async () => {
                callOrder.push('insertCache:revokedAllAt')
                return true
            })
            mockedCache.removeCache.mockResolvedValueOnce(true)

            const result = await appService.editApp(appId, { scopes: ['passport:identity:basic'] }, true)

            expect(result).toEqual(structuredReturn(true, 200, 'App basic info updated successfully'))
            expect(callOrder).toEqual(['batchDeleteConsentsByApp', 'insertCache:revokedAllAt'])
            expect(mockCurrentTimestamp).toHaveBeenCalledWith('milliseconds')
            expect(mockedCache.insertCache).toHaveBeenCalledWith(
                buildCacheKey('app.oauth.revokedAllAt', { appId }),
                2500,
                60 * 60
            )
        })
    })
})
