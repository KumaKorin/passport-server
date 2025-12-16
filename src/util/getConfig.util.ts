import { currentTimestamp } from '@util/common.util'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(process.cwd())
const __dirname = path.dirname(__filename)

dotenv.config()

export const appConfig = (
    configName: string,
    configType?: 'string' | 'number' | 'boolean',
    defaultValue?: string | number | boolean
) => {
    configName = `APP_${configName}`

    if (!process.env[configName]) {
        console.warn(
            '\x1b[33m' +
                `[${currentTimestamp('milliseconds', 'ISOString')}] [WARN] [util/getConfig] ${configName} is not set using default value: ${defaultValue}`
        )
        process.env[configName] = String(defaultValue)
    }

    switch (configType) {
        case 'string':
            return process.env[configName] as string
        case 'number':
            return Number(process.env[configName]) as number
        case 'boolean':
            return process.env[configName] === 'true'
        default:
            return process.env[configName]
    }
}

type ConfigValue = string | number | boolean
type ConfigType = 'string' | 'number' | 'boolean'
type ConfigDefinition = ConfigType | [ConfigType, ConfigValue]

export const appConfigs = (configMap: Record<string, ConfigDefinition>) => {
    const result: Record<string, ConfigValue | undefined> = {}

    for (const [name, definition] of Object.entries(configMap)) {
        if (Array.isArray(definition)) {
            result[name] = appConfig(name, definition[0], definition[1])
        } else {
            result[name] = appConfig(name, definition)
        }
    }
    return result
}

export const getPrivateKey = () => {
    const privateKeyPath = path.join(__dirname, '../../keys/private.key')
    if (!fs.existsSync(privateKeyPath)) {
        console.error(
            '\x1b[35m' +
                `[${currentTimestamp('milliseconds', 'ISOString')}] [CRITICAL] [util/getConfig] Private key file does not exist at: ${privateKeyPath}`
        )
        process.exit(1)
    }
    const privateKey = fs.readFileSync(privateKeyPath, 'utf-8')
    return privateKey.trim()
}
export const VerifierPrivateKey = getPrivateKey()

export const verifyCriticalConfigs = () => {
    const criticalConfigs = [
        'APP_PORT',
        'APP_SECRET',
        'APP_HASH_SALT_ROUNDS',
        'APP_DATABASE_URL',
        'APP_CACHE_TYPE',
        'APP_REDIS_HOST',
        'APP_REDIS_PORT',
        'APP_REDIS_DB'
    ]

    for (const config of criticalConfigs) {
        if (!process.env[config]) {
            console.error(
                '\x1b[35m' +
                    `[${currentTimestamp('milliseconds', 'ISOString')}] [CRITICAL] [util/getConfig] Critical config ${config} is not set`
            )
            process.exit(1)
        }
    }
}
