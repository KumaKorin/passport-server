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

        return structuredReturn(true, 200, 'Verifier data processed successfully', plainObj)
    } catch (err) {
        logger.error('service/verifier', 'Error processing verifier data', err)
        return structuredReturn(false, 500, 'Error processing verifier data')
    }
}
