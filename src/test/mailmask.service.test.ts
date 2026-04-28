import { mailMask } from '@service/mailmask.legacy.service'
import { findPlayerEmail } from '@service/player.legacy.service'
import { findUserEmail } from '@service/user.legacy.service'
import { structuredReturn } from '@util/common.util'

jest.mock('@service/player.service', () => ({
    findPlayerEmail: jest.fn()
}))

jest.mock('@service/user.service', () => ({
    findUserEmail: jest.fn()
}))

const mockFindPlayerEmail = findPlayerEmail as jest.MockedFunction<typeof findPlayerEmail>
const mockFindUserEmail = findUserEmail as jest.MockedFunction<typeof findUserEmail>

describe('mailmask.service', () => {
    beforeEach(() => {
        jest.clearAllMocks()
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    describe('generateMaskedEmail', () => {
        it('returns error when identifier or value is missing', () => {
            const result = mailMask.generateMaskedEmail('playerUUID', '')

            expect(result).toEqual(structuredReturn(false, 400, 'Identifier and value are required'))
        })

        it('generates player masked email', () => {
            const result = mailMask.generateMaskedEmail('playerUUID', 'abc-123')

            expect(result).toEqual(
                structuredReturn(true, 200, 'Mail mask generated successfully', 'abc-123.player@passport.miaomc.cn')
            )
        })

        it('generates user masked email', () => {
            const result = mailMask.generateMaskedEmail('userID', 'user-1')

            expect(result).toEqual(
                structuredReturn(true, 200, 'Mail mask generated successfully', 'user-1.user@passport.miaomc.cn')
            )
        })
    })

    describe('findRealEmail', () => {
        it('returns error for invalid format', async () => {
            const result = await mailMask.findRealEmail('not-a-mask@example.com')

            expect(result).toEqual(structuredReturn(false, 400, 'Invalid masked email format'))
        })

        it('returns player email when masked as player', async () => {
            mockFindPlayerEmail.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'player@example.com'))

            const result = await mailMask.findRealEmail('abcd-1234.player@passport.miaomc.cn')

            expect(result).toEqual(
                structuredReturn(true, 200, 'Real email retrieved successfully', 'player@example.com')
            )
            expect(mockFindPlayerEmail).toHaveBeenCalledWith('abcd-1234')
        })

        it('returns user email when masked as user', async () => {
            mockFindUserEmail.mockResolvedValueOnce(structuredReturn(true, 200, 'ok', 'user@example.com'))

            const result = await mailMask.findRealEmail('deadbeef.user@passport.miaomc.cn')

            expect(result).toEqual(structuredReturn(true, 200, 'Real email retrieved successfully', 'user@example.com'))
            expect(mockFindUserEmail).toHaveBeenCalledWith('deadbeef')
        })

        it('returns error when player lookup fails', async () => {
            mockFindPlayerEmail.mockResolvedValueOnce(structuredReturn(false, 404, 'Player not found'))

            const result = await mailMask.findRealEmail('abcd-1234.player@passport.miaomc.cn')

            expect(result).toEqual(structuredReturn(false, 404, 'Player not found'))
        })

        it('returns error when user lookup fails', async () => {
            mockFindUserEmail.mockResolvedValueOnce(structuredReturn(false, 500, 'User error'))

            const result = await mailMask.findRealEmail('deadbeef.user@passport.miaomc.cn')

            expect(result).toEqual(structuredReturn(false, 500, 'User error'))
        })
    })
})
