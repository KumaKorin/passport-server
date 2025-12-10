import { cache as cacheRepo } from './index.repo'

class Cache {
    async insertCache(key: string, value: string | number | Buffer | object, exp: number) {
        if (typeof value === 'object') return await cacheRepo.set(key, String(value), 'EX', exp)
        await cacheRepo.set(key, value, 'EX', exp)
    }

    async insertCachePermanently(key: string, value: string | number | Buffer) {
        await cacheRepo.set(key, value)
    }

    async removeCache(key: string) {
        await cacheRepo.del(key)
    }

    async readCache(key: string): Promise<string | null> {
        const value = await cacheRepo.get(key)
        return value
    }

    async clearCache() {
        await cacheRepo.flushdb()
    }
}

const cache = new Cache()
export { cache }
