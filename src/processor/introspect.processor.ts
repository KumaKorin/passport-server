import { isUserExist } from '@repo/user.repo'
import { findIntrospectToken, generateIntrospectToken, revokeIntrospectToken } from '@service/introspect.service'
import { findPlayer } from '@service/player.service'
import { findUser } from '@service/user.service'
import { structuredReturn } from '@util/common.util'

// =================================================================================================
// introspect processors
// =================================================================================================

export const processIntrospectTokenGeneration = async (
    identifier: 'id' | 'username' | 'email',
    value: string,
    playerUUID: string,
    clientName: string
) => {
    if (identifier !== 'id') {
        const { status, code, message, data } = await findUser(identifier, value)

        if (!status || !data) return structuredReturn(false, code || 404, message || 'User not found')
        value = data.id
    }
    const userExist = await isUserExist('id', value)
    if (!userExist.status) return structuredReturn(false, 404, 'User not found')

    const findResult = await findPlayer('uuid', playerUUID)
    if (!findResult.status || !findResult.data) return findResult
    const findData = findResult.data

    const profile = {
        uuid: findData.uuid,
        playerName: findData.playerName,
        scope: [],
        isPrimary: findData.isPrimary
    }

    const generateResult = await generateIntrospectToken(value, profile, clientName)
    const structuredData = generateResult.data ? generateResult.data : null

    return structuredReturn(generateResult.status, generateResult.code, generateResult.message, structuredData)
}

export const processIntrospectTokenReading = async (token: string) => {
    const readResult = await findIntrospectToken(token)
    if (!readResult.status || !readResult.data?.user_id || !readResult.data)
        return structuredReturn(false, readResult.code || 500, readResult.message || 'Internal error')

    const { need_rotate } = readResult.data

    const uid = readResult.data.user_id
    const userInfo = await findUser('id', uid)
    if (!userInfo.status || !userInfo.data)
        return structuredReturn(false, userInfo.code || 500, userInfo.message || 'Internal error')

    return structuredReturn(true, 200, 'Introspect token read successfully', {
        user: userInfo.data,
        need_rotate
    })
}

export const processIntrospectTokenRotation = async (token: string) => {
    const rotateResult = await findIntrospectToken(token)
    return rotateResult
}

export const processIntrospectTokenRevocation = async (token: string) => {
    const revokeResult = await revokeIntrospectToken(token)
    return revokeResult
}
