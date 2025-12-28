import { isPlayerBound } from '@repo/player.repo'
import { generateBindToken } from '@service/token.service'
import { verifierDecryptor } from '@service/verifier.service'
import { structuredReturn } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { infoClient } from '@util/infoClient.util'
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

enum VerifierActions {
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

        // TODO：如果用户绑定，动作为登录，执行token签发逻辑

        if (next === VerifierActions.BindPlayer) {
            // 若玩家未被绑定获取bindToken
            const bindToken = await generateBindToken(plainObj.player_uuid)
            if (!bindToken.status || !bindToken.data)
                return structuredReturn(false, 500, 'Error generating bind token for player')
            plainObj.bind_token = bindToken.data.bindToken
        }

        // 第六步：返回结果
        return structuredReturn(true, 200, 'Verifier data processed successfully', {
            next,
            ...plainObj
        })
    } catch (err) {
        logger.error('service/verifier', 'Error processing verifier data', err)
        return structuredReturn(false, 500, 'Error processing verifier data')
    }
}
