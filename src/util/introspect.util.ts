import { appConfig } from '@util/getConfig.util'
import { createHmac } from 'crypto'

class IntrospectUtil {
    private secret: string

    constructor() {
        this.secret = appConfig('SECRET', 'string') as string
    }
    public async caculateHash(clientName: string, expires: number, introspectToken: string) {
        const dataToHash = `${clientName}${this.secret}${expires}${introspectToken}`
        const hashResult = createHmac('sha256', dataToHash).digest('hex')
        return hashResult
    }
}

export const introspectUtil = new IntrospectUtil()
