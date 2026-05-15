import { cache } from '@repo/cache.repo'
import * as pairwiseService from '@service/pairwise.service'
import { generateHex, structuredReturn } from '@util/common.util'

jest.mock('@repo/cache.repo', () => ({
    cache: {
        lock: jest.fn(),
        unlock: jest.fn(),
        readCache: jest.fn(),
        insertCache: jest.fn(),
        removeCache: jest.fn()
    }
}))

jest.mock('@repo/apps.repo', () => ({
    readApp: jest.fn()
}))

jest.mock('@repo/pairwise.repo', () => ({
    insertPairwise: jest.fn(),
    readPairwiseByProfile: jest.fn(),
    deletePairwise: jest.fn(),
    readMailMaskedPairwise: jest.fn()
}))

jest.mock('@repo/profile.repo', () => ({
    readProfileWithUser: jest.fn()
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
        generateHex: jest.fn()
    }
})

const mockedCache = cache as jest.Mocked<typeof cache>
const mockGenerateHex = generateHex as jest.MockedFunction<typeof generateHex>

// Lazy-load mocked modules
const getMockedRepo = () => {
    const appsRepo = jest.requireMock('@repo/apps.repo') as { readApp: jest.Mock }
    const pairwiseRepo = jest.requireMock('@repo/pairwise.repo') as {
        insertPairwise: jest.Mock
        readPairwiseByProfile: jest.Mock
        deletePairwise: jest.Mock
        readMailMaskedPairwise: jest.Mock
    }
    const profileRepo = jest.requireMock('@repo/profile.repo') as { readProfileWithUser: jest.Mock }
    return { appsRepo, pairwiseRepo, profileRepo }
}

describe('pairwise.service', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    // ─── createPairwiseIdentifier ─────────────────────────────────────

    describe('createPairwiseIdentifier', () => {
        it('returns error when lock fails', async () => {
            mockedCache.lock.mockResolvedValueOnce(false as never)

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(429)
        })

        it('returns existing pairwise if already exists', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', { id: 'pw-1' }))

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(200)
        })

        it('returns error when app not found', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            appsRepo.readApp.mockResolvedValueOnce(structuredReturn(false, 404, 'App not found'))

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(404)
        })

        it('creates pairwise with mail mask (default behavior)', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { mail_mask: true } }
                })
            )
            mockGenerateHex.mockReturnValueOnce({ status: true, data: 'deadbeef' })
            pairwiseRepo.insertPairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'pw-1',
                    profileId: 'p1',
                    appId: 'a1',
                    mailMask: 'deadbeef'
                })
            )

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(pairwiseRepo.insertPairwise).toHaveBeenCalledWith('p1', 'a1', 'deadbeef')
        })

        it('retries on mail mask collision and succeeds', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            // readApp is called once before the loop, the source code also calls readApp inside the retry loop is not the case
            // but the code path uses needMask = readAppResult.data.options.pairwise?.mail_mask || true
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { mail_mask: true } }
                })
            )
            mockGenerateHex.mockReturnValueOnce({ status: true, data: 'dup1' })
            mockGenerateHex.mockReturnValueOnce({ status: true, data: 'unique1' })
            pairwiseRepo.insertPairwise
                .mockResolvedValueOnce(structuredReturn(false, 409, 'Unique constraint violation'))
                .mockResolvedValueOnce(
                    structuredReturn(true, 200, 'ok', { id: 'pw-1', profileId: 'p1', appId: 'a1', mailMask: 'unique1' })
                )

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
        })

        it('returns error after exhausting mail mask retries', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { mail_mask: true } }
                })
            )
            mockGenerateHex.mockReturnValue({ status: true, data: 'dup' })
            pairwiseRepo.insertPairwise.mockResolvedValue(structuredReturn(false, 409, 'conflict'))

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            // After 32 retries the function returns the "Failed to create" error
            expect(result.status).toBe(false)
            expect(result.code).toBe(500)
        })

        it('returns error when non-collision insert failure occurs', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { mail_mask: true } }
                })
            )
            mockGenerateHex.mockReturnValueOnce({ status: true, data: 'abc' })
            pairwiseRepo.insertPairwise.mockResolvedValueOnce(structuredReturn(false, 500, 'DB error'))

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
        })

        it('returns error when hex generation fails', async () => {
            mockedCache.lock.mockResolvedValueOnce(true as never)
            const { pairwiseRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { mail_mask: true } }
                })
            )
            mockGenerateHex.mockReturnValueOnce({ status: false })

            const result = await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(500)
        })

        it('unlocks in finally block', async () => {
            mockedCache.lock.mockResolvedValueOnce(false as never)

            await pairwiseService.createPairwiseIdentifier('p1', 'a1')

            expect(mockedCache.unlock).toHaveBeenCalled()
        })
    })

    // ─── findPairwiseIdentifier ───────────────────────────────────────

    describe('findPairwiseIdentifier', () => {
        it('returns from cache when available', async () => {
            mockedCache.readCache.mockResolvedValueOnce({ id: 'pw-1', profileId: 'p1', appId: 'a1' } as never)

            const result = await pairwiseService.findPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(result.data).toEqual({ id: 'pw-1', profileId: 'p1', appId: 'a1' })
        })

        it('returns from database and caches when not in cache', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { id: 'pw-1', profileId: 'p1', appId: 'a1' })
            )

            const result = await pairwiseService.findPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(mockedCache.insertCache).toHaveBeenCalled()
        })

        it('returns error when database lookup fails', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 500, 'DB error'))

            const result = await pairwiseService.findPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
        })

        it('handles unexpected exceptions', async () => {
            mockedCache.readCache.mockRejectedValueOnce(new Error('boom'))

            const result = await pairwiseService.findPairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(500)
        })
    })

    // ─── deletePairwiseIdentifier ─────────────────────────────────────

    describe('deletePairwiseIdentifier', () => {
        it('deletes pairwise and cleans up cache', async () => {
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.deletePairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'pw-1',
                    profileId: 'p1',
                    appId: 'a1',
                    mailMask: 'mask1'
                })
            )

            const result = await pairwiseService.deletePairwiseIdentifier('pw-1')

            expect(result.status).toBe(true)
            expect(mockedCache.removeCache).toHaveBeenCalledWith('pairwise:p1:a1')
            expect(mockedCache.removeCache).toHaveBeenCalledWith('pairwise:mailMask:mask1')
        })

        it('deletes pairwise without mail mask cache cleanup', async () => {
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.deletePairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'pw-1',
                    profileId: 'p1',
                    appId: 'a1',
                    mailMask: null
                })
            )

            const result = await pairwiseService.deletePairwiseIdentifier('pw-1')

            expect(result.status).toBe(true)
            expect(mockedCache.removeCache).toHaveBeenCalledTimes(1)
            expect(mockedCache.removeCache).toHaveBeenCalledWith('pairwise:p1:a1')
        })

        it('returns error when delete fails', async () => {
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.deletePairwise.mockResolvedValueOnce(structuredReturn(false, 500, 'DB error'))

            const result = await pairwiseService.deletePairwiseIdentifier('pw-1')

            expect(result.status).toBe(false)
        })

        it('handles unexpected exceptions', async () => {
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.deletePairwise.mockRejectedValueOnce(new Error('boom'))

            const result = await pairwiseService.deletePairwiseIdentifier('pw-1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(500)
        })
    })

    // ─── findRealEmailByMailMask ──────────────────────────────────────

    describe('findRealEmailByMailMask', () => {
        it('returns from cache when available', async () => {
            const cachedData = { profileId: 'p1', appId: 'a1', realEmail: 'real@example.com' }
            mockedCache.readCache.mockResolvedValueOnce(cachedData as never)

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(true)
            expect(result.data).toEqual(cachedData)
        })

        it('returns error when pairwise lookup fails', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo } = getMockedRepo()
            pairwiseRepo.readMailMaskedPairwise.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(false)
        })

        it('returns error when profile lookup fails', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo, profileRepo } = getMockedRepo()
            pairwiseRepo.readMailMaskedPairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { profileId: 'p1', appId: 'a1' })
            )
            profileRepo.readProfileWithUser.mockResolvedValueOnce(structuredReturn(false, 404, 'Profile not found'))

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(false)
        })

        it('returns error when profile has no email', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo, profileRepo } = getMockedRepo()
            pairwiseRepo.readMailMaskedPairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { profileId: 'p1', appId: 'a1' })
            )
            profileRepo.readProfileWithUser.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { id: 'p1', user: { email: null } })
            )

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(false)
        })

        it('returns error when app lookup fails', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo, profileRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readMailMaskedPairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { profileId: 'p1', appId: 'a1' })
            )
            profileRepo.readProfileWithUser.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { id: 'p1', user: { email: 'real@example.com' } })
            )
            appsRepo.readApp.mockResolvedValueOnce(structuredReturn(false, 404, 'App not found'))

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(false)
        })

        it('returns real email with allowed domains on success', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { pairwiseRepo, profileRepo, appsRepo } = getMockedRepo()
            pairwiseRepo.readMailMaskedPairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { profileId: 'p1', appId: 'a1' })
            )
            profileRepo.readProfileWithUser.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { id: 'p1', user: { email: 'real@example.com' } })
            )
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { smtp_domains: ['example.com'] }
                })
            )

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(true)
            expect(result.data).toEqual({
                profileId: 'p1',
                appId: 'a1',
                realEmail: 'real@example.com',
                allowedDomains: ['example.com']
            })
            expect(mockedCache.insertCache).toHaveBeenCalled()
        })

        it('handles unexpected exceptions', async () => {
            mockedCache.readCache.mockRejectedValueOnce(new Error('boom'))

            const result = await pairwiseService.findRealEmailByMailMask('mask1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(500)
        })
    })

    // ─── ensurePairwiseIdentifier ─────────────────────────────────────

    describe('ensurePairwiseIdentifier', () => {
        it('returns from cache when available', async () => {
            mockedCache.readCache.mockResolvedValueOnce({ id: 'pw-1' } as never)

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(result.data).toEqual({ id: 'pw-1' })
        })

        it('returns error when app not found', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { appsRepo } = getMockedRepo()
            appsRepo.readApp.mockResolvedValueOnce(structuredReturn(false, 404, 'App not found'))

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(404)
        })

        it('returns undefined when pairwise not enabled', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { appsRepo } = getMockedRepo()
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { enabled: false } }
                })
            )

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(result.data == null).toBe(true)
        })

        it('returns existing pairwise if found', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { appsRepo, pairwiseRepo } = getMockedRepo()
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { enabled: true } }
                })
            )
            // findPairwiseIdentifier will check cache again (null) then hit DB
            mockedCache.readCache.mockResolvedValueOnce(null)
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { id: 'pw-1', profileId: 'p1', appId: 'a1' })
            )

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(result.data).toEqual({ id: 'pw-1', profileId: 'p1', appId: 'a1' })
        })

        it('creates new pairwise when not found and pairwise enabled', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { appsRepo, pairwiseRepo } = getMockedRepo()
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { enabled: true, mail_mask: false } }
                })
            )
            // findPairwiseIdentifier → cache miss → DB miss
            mockedCache.readCache.mockResolvedValueOnce(null)
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))

            // createPairwiseIdentifier → lock
            mockedCache.lock.mockResolvedValueOnce(true as never)
            // createPairwiseIdentifier → check existing (not found)
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))
            // createPairwiseIdentifier → readApp
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { enabled: true, mail_mask: false } }
                })
            )
            // createPairwiseIdentifier → insert
            pairwiseRepo.insertPairwise.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', { id: 'pw-new', profileId: 'p1', appId: 'a1' })
            )

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(true)
            expect(result.data).toEqual({ id: 'pw-new', profileId: 'p1', appId: 'a1' })
        })

        it('returns error when creation fails', async () => {
            mockedCache.readCache.mockResolvedValueOnce(null)
            const { appsRepo, pairwiseRepo } = getMockedRepo()
            appsRepo.readApp.mockResolvedValueOnce(
                structuredReturn(true, 200, 'ok', {
                    id: 'a1',
                    options: { pairwise: { enabled: true, mail_mask: false } }
                })
            )
            // findPairwiseIdentifier → cache miss → DB miss
            mockedCache.readCache.mockResolvedValueOnce(null)
            pairwiseRepo.readPairwiseByProfile.mockResolvedValueOnce(structuredReturn(false, 404, 'not found'))

            // createPairwiseIdentifier → lock fails
            mockedCache.lock.mockResolvedValueOnce(false as never)

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
        })

        it('handles unexpected exceptions', async () => {
            mockedCache.readCache.mockRejectedValueOnce(new Error('boom'))

            const result = await pairwiseService.ensurePairwiseIdentifier('p1', 'a1')

            expect(result.status).toBe(false)
            expect(result.code).toBe(500)
        })
    })
})
