import { isJSON } from '@util/common.util'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'
import Redis from 'ioredis'

const CACHE_SETTING = {
    host: appConfig('REDIS_HOST', 'string', 'localhost') as string,
    port: appConfig('REDIS_PORT', 'number', 6379) as number,
    db: appConfig('REDIS_DB', 'number', 0) as number,
    password: appConfig('REDIS_PASSWORD', 'string', '') as string,
    connectTimeout: 10000
}

const cacheInstance = new Redis(CACHE_SETTING)

cacheInstance.on('error', (err) => {
    logger.error('repo/redis', 'Redis Client Error', err)
})

class Cache {
    private _serialize(value: string | number | Buffer | object | boolean): string | number | Buffer {
        if (typeof value === 'object' && !Buffer.isBuffer(value)) {
            return JSON.stringify(value)
        }
        return value as string | number | Buffer
    }

    async insertCache(
        key: string,
        value: string | number | Buffer | object | boolean,
        expSeconds: number,
        notNull: boolean = false
    ): Promise<boolean> {
        try {
            const stringValue = this._serialize(value)
            if (notNull) {
                const result = await cacheInstance.set(key, stringValue, 'EX', expSeconds, 'NX')
                return result === 'OK'
            } else {
                const result = await cacheInstance.set(key, stringValue, 'EX', expSeconds)
                return result === 'OK'
            }
        } catch (err) {
            logger.error('repo/redis', `Failed to set cache key: ${key}`, err)
            return false
        }
    }

    async updateCache(key: string, value: string | number | Buffer | object, expSeconds: number): Promise<boolean> {
        try {
            const stringValue = this._serialize(value)
            const isExist = await cacheInstance.exists(key)

            if (isExist === 0) {
                logger.warn('repo/redis', `Cache key does not exist for update: ${key}`)
                return false
            }

            const result = await cacheInstance.set(key, stringValue, 'EX', expSeconds)
            return result === 'OK'
        } catch (err) {
            logger.error('repo/redis', `Failed to update cache key: ${key}`, err)
            return false
        }
    }

    async readCache<T = string>(key: string): Promise<T | null> {
        try {
            const value = await cacheInstance.get(key)
            if (!value) return null

            const jsonCheck = isJSON<T>(value)
            if (jsonCheck.status && jsonCheck.data) {
                return jsonCheck.data
            }

            return value as unknown as T
        } catch (err) {
            logger.error('repo/redis', `Failed to read cache key: ${key}`, err)
            return null
        }
    }

    async resetExpire(key: string, expSeconds: number): Promise<boolean> {
        try {
            const result = await cacheInstance.expire(key, expSeconds)
            return result === 1
        } catch (err) {
            logger.error('repo/redis', `Failed to reset expire for cache key: ${key}`, err)
            return false
        }
    }

    async insertCachePermanently(key: string, value: string | number | Buffer | object): Promise<boolean> {
        try {
            const stringValue = this._serialize(value)
            await cacheInstance.set(key, stringValue)
            return true
        } catch (err) {
            logger.error('repo/redis', `Failed to set permanent cache: ${key}`, err)
            return false
        }
    }

    async removeCache(key: string): Promise<boolean> {
        try {
            await cacheInstance.del(key)
            return true
        } catch (err) {
            logger.error('repo/redis', `Failed to remove cache key: ${key}`, err)
            return false
        }
    }

    async clearCache() {
        try {
            logger.warn('repo/redis', 'Clearing entire Redis DB!')
            await cacheInstance.flushdb()
        } catch (err) {
            logger.error('repo/redis', 'Failed to flush db', err)
        }
    }
}

const cache = new Cache()

const handleExit = async () => {
    logger.info('repo/redis', 'Closing Redis connection...')
    await cacheInstance.quit()
}

process.on('SIGINT', handleExit)
process.on('SIGTERM', handleExit)
process.on('beforeExit', handleExit)

export { cache }
