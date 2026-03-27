import { processSessionGeneration } from '@processor/session.processor'
import { isPlayerBound } from '@repo/player.repo'
import { infoClient } from '@service/infoclient.service'
import { findPlayer } from '@service/player.service'
import { generateBindToken } from '@service/token.service'
import { verifierDecryptor } from '@service/verifier.service'
import { structuredReturn } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'
import crypto from 'crypto'

const appSalt = appConfig('VERIFIER_SALT', 'string', 'abc123')

interface VerifierDataPayload {
    token_uuid: string
    player_name: string
    player_uuid: string
    action: string
    expire_at: number | string
    [key: string]: unknown
}

export enum VerifierActions {
    Login = 'login',
    ResetPassword = 'reset_password',
    BindPlayer = 'bind_player'
}

export const processVerifierVerifyData = async (rawBase64: string, hash: string) => {
    logger.debug('service/verifier', 'Processing verifier data')
    try {
        // 第一步: 尝试解密数据
        const decryptedData = await verifierDecryptor.Decryptor(rawBase64)
        if (!decryptedData.status || !decryptedData.data)
            return structuredReturn(false, 400, decryptedData.message || 'Error decrypting verifier data')

        // 第二步：校验数据完整性
        if (!decryptedData.data || !decryptedData.data.plainBase64 || !decryptedData.data.plainJSON)
            return structuredReturn(false, 400, 'No decrypted data found')

        const plainObj = decryptedData.data.plainJSON as VerifierDataPayload
        const plainRaw = decryptedData.data.plainBase64

        const keysShouldExist = ['token_uuid', 'player_name', 'player_uuid', 'action', 'expire_at']

        for (const key of keysShouldExist) {
            if (!plainObj[key]) {
                return structuredReturn(false, 400, `Missing necessary field: ${key}`)
            }
        }

        // 第三步：校验数据有效期
        const currentMillis = Date.now()
        const expireAt = Number(plainObj.expire_at)

        if (currentMillis > expireAt) return structuredReturn(false, 400, 'Verifier data has expired')

        // 第四步：校验数据哈希值
        const verifierTokenResult = await infoClient.getVerifierToken(plainObj.token_uuid)
        if (!verifierTokenResult.status || !verifierTokenResult.data)
            return structuredReturn(false, 400, 'Invalid verifier token')

        const verifierToken = verifierTokenResult.data.token as string

        const structuredData = plainRaw + verifierToken + appSalt
        const calculatedHash = crypto.createHash('sha256').update(structuredData).digest('hex')

        if (calculatedHash !== hash) {
            logger.debug('service/verifier', `Hash mismatch: calculated ${calculatedHash}, provided ${hash}`, {
                structuredData
            })
            return structuredReturn(false, 400, 'Verifier data integrity check failed: Hash mismatch')
        }

        // 第五步：计算下一步动作
        let next: VerifierActions = plainObj.action as VerifierActions
        const isPlayerBoundResult = await isPlayerBound(plainObj.player_uuid)
        if (!isPlayerBoundResult.status) return structuredReturn(false, 500, 'Error checking player binding status')

        if (isPlayerBoundResult.data === false) next = VerifierActions.BindPlayer

        if (next === VerifierActions.BindPlayer) {
            // 若玩家未被绑定获取bindToken
            const bindToken = await generateBindToken(plainObj.player_uuid, plainObj.player_name)
            if (!bindToken.status || !bindToken.data)
                return structuredReturn(false, 500, 'Error generating bind token for player')
            plainObj.bind_token = bindToken.data
        }

        // 若玩家已绑定且动作为登录，将获取玩家信息后尝试签发Session Token
        if (next === VerifierActions.Login) {
            // 获取玩家信息
            const { status: playerDataStatus, data: playerData } = await findPlayer('uuid', plainObj.player_uuid)
            if (!playerDataStatus || !playerData) return structuredReturn(false, 500, 'Error retrieving player data')

            const { status: newSessionStatus, data: newSession } = await processSessionGeneration(
                'player_uuid',
                playerData.uuid
            )
            if (!newSessionStatus || !newSession) return structuredReturn(false, 500, 'Error retrieving player data')

            return structuredReturn(true, 200, 'Verifier data processed successfully', {
                next,
                payload: {
                    session: { ...newSession }
                }
            })
        }

        // 第六步：如果不处理登录，直接返回解密结果
        return structuredReturn(true, 200, 'Verifier data processed successfully', {
            next,
            payload: {
                ...plainObj
            }
        })
    } catch (err) {
        logger.error('service/verifier', 'Error processing verifier data', err)
        return structuredReturn(false, 500, 'Error processing verifier data')
    }
}
