import { cache } from '@repo/cache.repo'
import { countPlayersByUserId } from '@repo/player.repo'
import { AuditService } from '@service/audit.service'
import {
    findIntrospectToken,
    generateIntrospectToken,
    revokeIntrospectToken,
    rotateIntrospectToken
} from '@service/introspect.service'
import { mailMask } from '@service/mailmask.service'
import { findPlayer, findPlayerByUser, findPlayerEmail, isPlayerBelongToUser } from '@service/player.service'
import { findSessionData, revokeSessionToken } from '@service/session.service'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

// =================================================================================================
// introspect processors
// =================================================================================================

export const processIntrospectTokenReading = async (token: string) => {
    logger.debug('processor/introspect', 'Processing introspect token reading', { token: token.slice(0, 8) + '*****' })
    try {
        const {
            status: readResult,
            data: readData,
            code: readCode,
            message: readMessage
        } = await findIntrospectToken(token)
        if (!readResult || !readData || !readData.user_id || !readData.profile)
            return structuredReturn(false, readCode || 500, readMessage || 'Internal error')

        const sessionStatus = await findSessionData(readData.session_token)
        if (!sessionStatus.status || !sessionStatus.data) {
            await revokeIntrospectToken(token)
            await revokeSessionToken(readData.session_token)
            await cache.removeCache(`session:introspect_mapping:${readData.session_token}`)
            return structuredReturn(false, 401, 'Associated session is invalid, introspect token revoked')
        }

        const { need_rotate } = readData

        const profileId = readData.profile.profile_uuid
        const playerInfo = await findPlayer('uuid', profileId)
        if (!playerInfo.status || !playerInfo.data)
            return structuredReturn(false, playerInfo.code || 500, playerInfo.message || 'Internal error')

        const maskedEmail = await mailMask.generateMaskedEmail('playerUUID', profileId)
        if (!maskedEmail.status || !maskedEmail.data)
            return structuredReturn(false, 500, 'Error generating masked email')

        const realEmail = await findPlayerEmail(profileId)
        if (!realEmail.status || !realEmail.data)
            return structuredReturn(false, realEmail.code || 500, realEmail.message || 'Internal error')

        // TODO: 获取玩家皮肤后生成有关该皮肤的 Avatar URL 字段
        const structuredProfile = {
            uuid: playerInfo.data.uuid,
            player_name: playerInfo.data.playerName,
            is_primary: playerInfo.data.isPrimary,
            role: playerInfo.data.role,
            scope: readData.profile.profile_scope,
            email: {
                masked: maskedEmail.data,
                real: realEmail.data
            }
        }

        return structuredReturn(true, 200, 'Introspect token read successfully', {
            profile: structuredProfile,
            expire_at: readData.expire_at,
            need_rotate
        })
    } catch (err) {
        logger.error('processor/introspect', 'Error processing introspect token reading', err)
        return structuredReturn(false, 500, 'Error processing introspect token reading')
    }
}

export const processIntrospectTokenRotation = async (token: string) => {
    const rotateResult = await rotateIntrospectToken(token)
    return rotateResult
}

export const processIntrospectTokenRevocation = async (token: string) => {
    const revokeResult = await revokeIntrospectToken(token)
    return revokeResult
}

export const processIntrospectTokenGenerationBySession = async (
    sToken: string,
    clientName: string,
    profileId?: string
) => {
    logger.debug('processor/introspect', 'Processing introspect token generation by session', {
        sToken: 'qwqawa',
        clientName
    })

    try {
        const { status: sStatus, code: sCode, message: sMsg, data: sData } = await findSessionData(sToken)
        if (!sStatus || !sData) return structuredReturn(false, sCode || 500, sMsg || 'Internal error')

        if (!sData.is_primary && !sData.profile)
            return structuredReturn(false, 400, 'Session is not primary and has no profile')

        // 只有当session为主要session且传入了profileId时，才以该profileId生成主要Introspect Token
        if (sData.is_primary && profileId) {
            // 验证该profileId是否属于该user
            const { status: belongStatus, data: belongData } = await isPlayerBelongToUser(profileId, sData.user_id)
            if (!belongStatus) return structuredReturn(false, 500, 'Internal error')
            if (!belongData)
                return structuredReturn(false, 400, 'The specified profile does not belong to the session user')

            // 以该profileId生成Introspect Token
            const {
                status: generateStatus,
                data: generateData,
                code: generateCode,
                message: generateMessage
            } = await generateIntrospectToken(
                sData.user_id,
                {
                    uuid: profileId,
                    playerName: '',
                    scope: [],
                    isPrimary: true
                },
                clientName,
                sToken
            )

            AuditService.recordAudit({
                action: 'introspect_token_generated_by_session_with_profile',
                details: {
                    userId: sData.user_id,
                    profileId: profileId,
                    clientName: clientName
                }
            })

            return structuredReturn(generateStatus, generateCode, generateMessage, generateData)
        }

        // 若不是主要会话且有角色信息，则以角色信息生成 Introspect Token
        if (!sData.is_primary && sData.profile) {
            const {
                status: generateStatus,
                data: generateData,
                code: generateCode,
                message: generateMessage
            } = await generateIntrospectToken(
                sData.user_id,
                {
                    uuid: sData.profile.profile_uuid,
                    playerName: sData.profile.profile_name,
                    scope: sData.profile.profile_scope,
                    isPrimary: false
                },
                clientName,
                sToken
            )

            AuditService.recordAudit({
                action: 'introspect_token_generated_by_session_with_profile',
                details: {
                    userId: sData.user_id,
                    profileId: sData.profile.profile_uuid,
                    clientName: clientName
                }
            })

            return structuredReturn(generateStatus, generateCode, generateMessage, generateData)
        }

        // 如果是主要会话
        // 1. 检查是否包含角色信息 如果包含则按照角色信息生成 Introspect Token(在上方已处理)
        // 2. 如果不包含角色信息 且该 user 仅有一个主要角色 则以该角色信息生成 Introspect Token
        // 3. 如果不包含角色信息 且该 user 有多个角色 则返回全部 角色的基础信息 要求用户选择角色后重新请求生成 Introspect Token
        if (sData.is_primary) {
            // 获取该 user 的角色数量
            const { status: countResult, data: countData } = await countPlayersByUserId(sData.user_id)
            if (!countResult || !countData) return structuredReturn(false, 500, 'Internal error')

            if (countData === 0) return structuredReturn(false, 404, 'No player found for this user')

            // 分支1：仅有一个角色，直接生成 Introspect Token
            if (countData === 1) {
                const { status: readResult, data: readData } = await findPlayerByUser(sData.user_id)
                if (!readResult || !readData) return structuredReturn(false, 500, 'Internal error')

                const readDataItem = readData[0]
                if (!readDataItem) return structuredReturn(false, 500, 'Internal error')

                const {
                    status: generateStatus,
                    data: generateData,
                    code: generateCode,
                    message: generateMessage
                } = await generateIntrospectToken(
                    sData.user_id,
                    {
                        uuid: readDataItem.uuid,
                        playerName: readDataItem.playerName,
                        scope: [],
                        isPrimary: true
                    },
                    clientName,
                    sToken
                )
                AuditService.recordAudit({
                    action: 'introspect_token_generated_by_session_with_profile',
                    details: {
                        userId: sData.user_id,
                        profileId: readDataItem.uuid,
                        clientName: clientName
                    }
                })

                return structuredReturn(generateStatus, generateCode, generateMessage, generateData)
            } else {
                // 分支2：有多个角色，返回角色列表供用户选择
                const {
                    status: listResult,
                    data: listData,
                    code: listCode,
                    message: listMessage
                } = await findPlayerByUser(sData.user_id)
                if (!listResult || !listData)
                    return structuredReturn(false, listCode || 500, listMessage || 'Internal error')

                const filteredList = listData?.map((player) => ({
                    uuid: player.uuid,
                    playerName: player.playerName,
                    isPrimary: player.isPrimary
                }))

                return structuredReturn(true, 300, 'Multiple players found, please select one', filteredList)
            }
        }
        // 若无任何条件满足则返回错误
        return structuredReturn(false, 400, 'Cannot generate introspect token with the given session data')
    } catch (err) {
        logger.error('processor/introspect', 'Error processing introspect token generation by session', err)
        return structuredReturn(false, 500, 'Error processing introspect token generation by session')
    }
}

/* 已经被完全重构 关于 Introspect Token 的处理逻辑，先前的逻辑是与用户强关联的逻辑
 现在已经调整为与玩家强相关联的逻辑
 因此，原有的通过用户标识符（id/username/email）来生成 Introspect Token 的逻辑已经废弃
 取而代之的是通过 Session 来生成 Introspect Token 的逻辑
 固废弃掉以下函数的实现，保留函数签名以防止调用报错，实际调用均已替换为新的处理逻辑
*/
// export const processIntrospectTokenGeneration = async (
//     identifier: 'id' | 'username' | 'email',
//     value: string,
//     playerUUID: string,
//     clientName: string
// ) => {
//     if (identifier !== 'id') {
//         const { status, code, message, data } = await findUser(identifier, value)

//         if (!status || !data) return structuredReturn(false, code || 404, message || 'User not found')
//         value = data.id
//     }

//     const userExist = await isUserExist('id', value)
//     if (!userExist.status) return structuredReturn(false, 404, 'User not found')

//     const findResult = await findPlayer('uuid', playerUUID)
//     if (!findResult.status || !findResult.data) return findResult
//     const findData = findResult.data

//     const profile = {
//         uuid: findData.uuid,
//         playerName: findData.playerName,
//         scope: [],
//         isPrimary: findData.isPrimary
//     }

//     const generateResult = await generateIntrospectToken(value, profile, clientName)
//     const structuredData = generateResult.data ? generateResult.data : null

//     return structuredReturn(generateResult.status, generateResult.code, generateResult.message, structuredData)
// }
