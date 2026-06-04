import { appConfig } from '@util/getConfig.util'

export const corsResolver = () => {
    const allowedOrigins = appConfig('CORS_ORIGIN', 'string', '*.miaomc.cn') as string
    const splitOrigins = allowedOrigins.split(',').map((origin) => origin.trim())

    let origins: (string | RegExp)[] = []
    for (const origin of splitOrigins) {
        if (origin.includes('*')) {
            const pattern = origin.replaceAll('.', '\\.').replaceAll('*', '.*')
            origins.push(new RegExp(`^${pattern}$`))
        } else {
            origins.push(origin)
        }
    }
    return origins
}
