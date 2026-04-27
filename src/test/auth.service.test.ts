import { isUserRegistrable, updateUser } from '@repo/user.legacy.repo'
import * as authService from '@service/auth.service'
import { checkPasswd, hashPasswd } from '@service/passwd.service'
import { findUserPasswd } from '@service/user.legacy.service'
import { isEmail, structuredReturn } from '@util/common.util'
import bcrypt from 'bcrypt'

jest.mock('@service/user.service', () => ({
    findUserPasswd: jest.fn()
}))

jest.mock('@service/passwd.service', () => ({
    checkPasswd: jest.fn(),
    hashPasswd: jest.fn()
}))

jest.mock('@repo/user.repo', () => ({
    isUserRegistrable: jest.fn(),
    updateUser: jest.fn()
}))

jest.mock('@util/common.util', () => {
    const actual = jest.requireActual('@util/common.util')
    return {
        ...actual,
        isEmail: jest.fn()
    }
})

jest.mock('@util/logger.util', () => ({
    logger: {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }
}))

jest.mock('bcrypt', () => ({
    compare: jest.fn()
}))

const mockFindUserPasswd = findUserPasswd as jest.MockedFunction<typeof findUserPasswd>
const mockCheckPasswd = checkPasswd as jest.MockedFunction<typeof checkPasswd>
const mockHashPasswd = hashPasswd as jest.MockedFunction<typeof hashPasswd>
const mockIsUserRegistrable = isUserRegistrable as jest.MockedFunction<typeof isUserRegistrable>
const mockUpdateUser = updateUser as jest.MockedFunction<typeof updateUser>
const mockIsEmail = isEmail as jest.MockedFunction<typeof isEmail>
const mockBcryptCompare = bcrypt.compare as unknown as jest.MockedFunction<
    (passwd: string, hashed: string) => Promise<boolean>
>

describe('auth.service', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    describe('verifyPasswd', () => {
        it('returns error when user password lookup fails', async () => {
            mockFindUserPasswd.mockResolvedValueOnce(structuredReturn(false, 500, 'lookup failed'))

            const result = await authService.verifyPasswd('email', 'user@example.com', 'pass')

            expect(result).toEqual(structuredReturn(false, 500, 'lookup failed'))
        })

        it('returns error when user password is missing', async () => {
            mockFindUserPasswd.mockResolvedValueOnce(structuredReturn(true, 404, 'not found', null))

            const result = await authService.verifyPasswd('email', 'user@example.com', 'pass')

            expect(result).toEqual(structuredReturn(false, 404, 'Unable to find user passwd'))
        })

        it('returns invalid when bcrypt compare fails', async () => {
            mockFindUserPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'hashed'))
            mockBcryptCompare.mockResolvedValueOnce(false)

            const result = await authService.verifyPasswd('email', 'user@example.com', 'pass')

            expect(result).toEqual(structuredReturn(false, 401, 'Invalid password'))
        })

        it('returns success when bcrypt compare succeeds', async () => {
            mockFindUserPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'hashed'))
            mockBcryptCompare.mockResolvedValueOnce(true)

            const result = await authService.verifyPasswd('email', 'user@example.com', 'pass')

            expect(result).toEqual(structuredReturn(true, 200, 'Password is valid', { compare: true }))
        })

        it('returns error when compare throws', async () => {
            mockFindUserPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'hashed'))
            mockBcryptCompare.mockRejectedValueOnce(new Error('boom'))

            const result = await authService.verifyPasswd('email', 'user@example.com', 'pass')

            expect(result).toEqual(structuredReturn(false, 500, 'Error to verify user password'))
        })
    })

    describe('updateUserPasswd', () => {
        it('returns error for invalid email format', async () => {
            mockIsEmail.mockReturnValueOnce({ status: false })

            const result = await authService.updateUserPasswd('email', 'bad-email', 'Strong@123')

            expect(result).toEqual(structuredReturn(false, 400, 'Invalid email format'))
            expect(mockCheckPasswd).not.toHaveBeenCalled()
        })

        it('returns error when password validation fails', async () => {
            mockIsEmail.mockReturnValueOnce({ status: true })
            mockCheckPasswd.mockResolvedValueOnce(structuredReturn(false, 400, 'Password is too weak'))

            const result = await authService.updateUserPasswd('email', 'user@example.com', 'weak')

            expect(result).toEqual(structuredReturn(false, 400, 'Password is too weak'))
        })

        it('returns error when user registry check fails', async () => {
            mockIsEmail.mockReturnValueOnce({ status: true })
            mockCheckPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockIsUserRegistrable.mockResolvedValueOnce(structuredReturn(false, 500, 'registry error'))

            const result = await authService.updateUserPasswd('email', 'user@example.com', 'Strong@123')

            expect(result).toEqual(structuredReturn(false, 500, 'registry error'))
        })

        it('returns error when password hashing fails', async () => {
            mockIsEmail.mockReturnValueOnce({ status: true })
            mockCheckPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockIsUserRegistrable.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockHashPasswd.mockResolvedValueOnce(structuredReturn(false, 500, 'hash error'))

            const result = await authService.updateUserPasswd('email', 'user@example.com', 'Strong@123')

            expect(result).toEqual(structuredReturn(false, 500, 'hash error'))
        })

        it('returns error when user update fails', async () => {
            mockIsEmail.mockReturnValueOnce({ status: true })
            mockCheckPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockIsUserRegistrable.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockHashPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'hashed'))
            mockUpdateUser.mockResolvedValueOnce(structuredReturn(false, 500, 'update error'))

            const result = await authService.updateUserPasswd('email', 'user@example.com', 'Strong@123')

            expect(result).toEqual(structuredReturn(false, 500, 'update error'))
        })

        it('returns success when update succeeds', async () => {
            mockIsEmail.mockReturnValueOnce({ status: true })
            mockCheckPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockIsUserRegistrable.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockHashPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'hashed'))
            mockUpdateUser.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))

            const result = await authService.updateUserPasswd('email', 'user@example.com', 'Strong@123')

            expect(result).toEqual(structuredReturn(true, 200, 'Password updated successfully'))
        })

        it('returns error when unexpected exception occurs', async () => {
            mockIsEmail.mockReturnValueOnce({ status: true })
            mockCheckPasswd.mockResolvedValueOnce(structuredReturn(true, 200, 'ok'))
            mockIsUserRegistrable.mockRejectedValueOnce(new Error('boom'))

            const result = await authService.updateUserPasswd('email', 'user@example.com', 'Strong@123')

            expect(result).toEqual(structuredReturn(false, 500, 'Error to update user password'))
        })
    })
})
