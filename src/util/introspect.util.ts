import { cache } from '@repo/cache.repo'
import { structuredReturn } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { createHmac } from 'crypto'

class IntrospectUtil {
    private secret: string

    constructor() {
        this.secret = appConfig('SECRET', 'string') as string
    }

    public async caculateHash(clientName: string, expires: number, introspectToken: string) {
        const dataToHash = `${clientName}${expires}${introspectToken}`
        const hashResult = createHmac('sha256', this.secret).update(dataToHash).digest('hex')
        return hashResult
    }

    public async verifyHash(clientName: string, expires: number, introspectToken: string, clientHash: string) {
        // 如果 hash 已被使用则拒绝
        const cacheResult = await cache.readCache(`introspect_hash_${clientHash}`)
        if (cacheResult) return structuredReturn(false, 400, 'Hash already used')

        const expectedHash = await this.caculateHash(clientName, expires, introspectToken)
        if (expectedHash !== clientHash) return structuredReturn(false, 400, 'Hash verification failed')

        await cache.insertCache(`introspect_hash_${clientHash}`, true, 300, true)
        return structuredReturn(true, 200, 'Hash verified successfully')
    }
}

export const introspectUtil = new IntrospectUtil()
