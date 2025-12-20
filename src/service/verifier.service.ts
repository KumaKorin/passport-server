import { isJSON, structuredReturn } from '@util/common.util'
import { appConfig, VerifierPrivateKey } from '@util/getConfig.util'
import { infoClient } from '@util/infoClient.util'
import { logger } from '@util/logger.util'
import crypto, { createDecipheriv } from 'crypto'

const appSalt = appConfig('VERIFIER_SALT', 'string', 'abc123')

interface AESDecryptorOption {
    algorithm: string
    iv: string
    authTag: string
}

interface RawJSON {
    encryptedKey: string
    iv: string
    algorithmVersion: number
    encryptedData: string
    authTag: string
}

export class VerifierDecryptor {
    private privateKey: string

    constructor() {
        this.privateKey = VerifierPrivateKey
    }

    async Decryptor(rawBase64: string) {
        try {
            // 1.将请求转换成JSON格式
            const step1 = Buffer.from(rawBase64, 'base64').toString('utf-8')
            const encryptedJSON = isJSON(step1)
            if (!encryptedJSON.status)
                return structuredReturn(false, 400, 'Decryptor: Failed when processing JSON Parse')

            const rawJSON = encryptedJSON.data as RawJSON

            // 2.解密密钥(RSA)
            const step2 = this.RSADecrypto(rawJSON.encryptedKey)
            if (!step2.status || !step2.data)
                return structuredReturn(false, 400, step2.message || 'Decryptor: Failed when processing RSA decrypt')

            const AESKey = step2.data

            // 2.1 获取必要的AES解密信息
            const iv = rawJSON.iv
            const algorithm = this.getEncryptionAlgorithmByVersion(rawJSON.algorithmVersion as number)

            const encryptedAESData = rawJSON.encryptedData
            const authTag = rawJSON.authTag

            if (!iv || !algorithm || !encryptedAESData || !authTag)
                return structuredReturn(false, 400, 'Decryptor: Missing necessary data')

            // 3.解密明文(AES)
            const AESDecryptOptions: AESDecryptorOption = {
                algorithm: algorithm,
                iv: iv,
                authTag: authTag
            }

            const step3 = this.AESDecryptor(encryptedAESData, AESKey!, AESDecryptOptions)
            if (!step3.status || !step3.data)
                return structuredReturn(false, 400, 'Decryptor: Failed when processing AES decrypt')

            const decryptedBase64Data = step3.data
            const plainBase64Data = Buffer.from(decryptedBase64Data, 'base64').toString('utf-8')
            const decodedJSON = isJSON(Buffer.from(plainBase64Data, 'base64').toString('utf-8'))

            if (!decodedJSON.status) return structuredReturn(false, 400, 'Decryptor: Failed when processing JSON Parse')

            return structuredReturn(true, 200, 'Decryptor: Success', {
                plainBase64: plainBase64Data,
                plainJSON: decodedJSON.data
            })
        } catch (error) {
            logger.error('service/VerifierDecryptor', 'Decryptor error:', error)
            return structuredReturn(false, 500, 'Decryptor: Something went wrong, please try again later.')
        }
    }

    RSADecrypto(encryptedData: string) {
        try {
            const decryptedData = crypto.privateDecrypt(
                {
                    key: this.privateKey,
                    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                    oaepHash: 'sha256',
                    oaepLabel: Buffer.alloc(0)
                },
                Buffer.from(encryptedData, 'base64')
            )

            if (!decryptedData) return structuredReturn(false, 400, 'stage-RSADecrypt Missing data')
            return structuredReturn(true, 200, 'RSA decryption success', decryptedData)
        } catch (error) {
            logger.error('service/VerifierDecryptor', 'RSADecrypto error:', error)
            return structuredReturn(false, 500, 'stage-RSADecrypt Error when decrypting data')
        }
    }

    AESDecryptor(rawBase64: string, rawKey: Buffer, options: AESDecryptorOption) {
        try {
            const key = rawKey
            const iv = Buffer.from(options.iv, 'base64')
            const authTag = Buffer.from(options.authTag, 'base64')

            const decipher = createDecipheriv(options.algorithm, key, iv) as crypto.DecipherGCM
            if (options.algorithm.includes('gcm')) {
                decipher.setAuthTag(authTag)
            }

            const encryptedData = Buffer.from(rawBase64, 'base64')

            let decryptedData = decipher.update(encryptedData)
            decryptedData = Buffer.concat([decryptedData, decipher.final()])

            return structuredReturn(true, 200, 'AES decryption success', decryptedData.toString('base64'))
        } catch (error) {
            return structuredReturn(
                false,
                500,
                `Decryptor: AES decryption failed - ${error instanceof Error ? error.message : 'Unknown error'}`
            )
        }
    }

    getEncryptionAlgorithmByVersion(version: number) {
        if (version === 1.0) {
            return 'aes-256-gcm'
        }

        return 'aes-256-gcm'
    }
}

export const verifierDecryptor = new VerifierDecryptor()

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
