import type { CacheRedisKey } from '@passport-types/cache.type'

interface CacheEntry {
    kind: 'value' | 'counter' | 'set' | 'zset' | 'lock'
    value: unknown
    expiresAt: number | null // epoch ms, null = no expiration
}

const cloneValue = <T>(val: T): T => {
    if (val === null || val === undefined || typeof val !== 'object') return val
    if (Buffer.isBuffer(val)) return Buffer.from(val) as unknown as T
    if (val instanceof Date) return new Date(val.getTime()) as unknown as T
    return structuredClone(val)
}

const parseScoreBound = (bound: string | number, isMin: boolean): { value: number; inclusive: boolean } => {
    if (typeof bound === 'number') return { value: bound, inclusive: true }
    if (bound === '-inf') return { value: -Infinity, inclusive: true }
    if (bound === '+inf' || bound === 'inf') return { value: Infinity, inclusive: true }
    if (bound.startsWith('(')) {
        return { value: Number(bound.slice(1)), inclusive: false }
    }
    const parsed = Number(bound)
    return { value: Number.isNaN(parsed) ? (isMin ? -Infinity : Infinity) : parsed, inclusive: true }
}

/**
 * 离线测试用内存 Redis 实现。
 * 完整对齐 `@repo/cache.repo` 暴露的 `cache` 实例接口，支持真实 TTL、NX/XX、Set、ZSet、Lock。
 */
export class MemoryCache {
    private store = new Map<string, CacheEntry>()

    private getLiveEntry(key: string): CacheEntry | undefined {
        const entry = this.store.get(key)
        if (!entry) return undefined
        if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
            this.store.delete(key)
            return undefined
        }
        return entry
    }

    async insertCache(
        key: CacheRedisKey<'value'>,
        value: string | number | Buffer | object | boolean,
        expSeconds: number,
        notNull: boolean = false
    ): Promise<boolean> {
        const existing = this.getLiveEntry(key)
        if (notNull && existing) return false
        this.store.set(key, {
            kind: 'value',
            value: cloneValue(value),
            expiresAt: Date.now() + expSeconds * 1000
        })
        return true
    }

    async updateCache(
        key: CacheRedisKey<'value'>,
        value: string | number | Buffer | object | boolean,
        expSeconds: number
    ): Promise<boolean> {
        const existing = this.getLiveEntry(key)
        if (!existing) return false
        this.store.set(key, {
            kind: 'value',
            value: cloneValue(value),
            expiresAt: Date.now() + expSeconds * 1000
        })
        return true
    }

    async checkKeyExpire(key: CacheRedisKey): Promise<number | null> {
        const entry = this.getLiveEntry(key)
        if (!entry || entry.expiresAt === null) return null
        const remaining = Math.ceil((entry.expiresAt - Date.now()) / 1000)
        return remaining >= 0 ? remaining : null
    }

    async isKeyExist(key: CacheRedisKey): Promise<boolean> {
        return this.getLiveEntry(key) !== undefined
    }

    async readCache<T = string>(key: CacheRedisKey<'value'>): Promise<T | null> {
        const entry = this.getLiveEntry(key)
        if (!entry) return null
        return cloneValue(entry.value) as T
    }

    async resetExpire(key: CacheRedisKey, expSeconds: number): Promise<boolean> {
        const entry = this.getLiveEntry(key)
        if (!entry) return false
        entry.expiresAt = Date.now() + expSeconds * 1000
        return true
    }

    async increment(key: CacheRedisKey<'counter'>, expireSeconds?: number): Promise<number> {
        const existing = this.getLiveEntry(key)
        const nextVal = (typeof existing?.value === 'number' ? existing.value : 0) + 1
        this.store.set(key, {
            kind: 'counter',
            value: nextVal,
            expiresAt: expireSeconds ? Date.now() + expireSeconds * 1000 : (existing?.expiresAt ?? null)
        })
        return nextVal
    }

    async insertCachePermanently(
        key: CacheRedisKey<'value'>,
        value: string | number | Buffer | object | boolean
    ): Promise<boolean> {
        this.store.set(key, {
            kind: 'value',
            value: cloneValue(value),
            expiresAt: null
        })
        return true
    }

    async setAdd(key: CacheRedisKey<'set'>, value: string | number, expSeconds?: number): Promise<boolean> {
        const existing = this.getLiveEntry(key)
        const set = existing?.kind === 'set' ? (existing.value as Set<string>) : new Set<string>()
        set.add(String(value))
        this.store.set(key, {
            kind: 'set',
            value: set,
            expiresAt: expSeconds ? Date.now() + expSeconds * 1000 : (existing?.expiresAt ?? null)
        })
        return true
    }

    async setRemove(key: CacheRedisKey<'set'>, value: string | number): Promise<boolean> {
        const existing = this.getLiveEntry(key)
        if (existing?.kind === 'set') {
            ;(existing.value as Set<string>).delete(String(value))
        }
        return true
    }

    async setIsMember(key: CacheRedisKey<'set'>, value: string | number): Promise<boolean | number> {
        const existing = this.getLiveEntry(key)
        if (!existing || existing.kind !== 'set') return false
        return (existing.value as Set<string>).has(String(value))
    }

    async setMembers(key: CacheRedisKey<'set'>): Promise<string[]> {
        const existing = this.getLiveEntry(key)
        if (!existing || existing.kind !== 'set') return []
        return Array.from(existing.value as Set<string>)
    }

    async sortedSetAdd(key: CacheRedisKey<'zset'>, score: number, member: string): Promise<boolean> {
        const existing = this.getLiveEntry(key)
        const zset = existing?.kind === 'zset' ? (existing.value as Map<string, number>) : new Map<string, number>()
        zset.set(member, score)
        this.store.set(key, {
            kind: 'zset',
            value: zset,
            expiresAt: existing?.expiresAt ?? null
        })
        return true
    }

    async sortedSetRangeByScore(
        key: CacheRedisKey<'zset'>,
        min: string | number,
        max: string | number,
        withScores: boolean = false
    ): Promise<string[]> {
        const existing = this.getLiveEntry(key)
        if (!existing || existing.kind !== 'zset') return []
        const zset = existing.value as Map<string, number>
        const minBound = parseScoreBound(min, true)
        const maxBound = parseScoreBound(max, false)

        const matched = Array.from(zset.entries())
            .filter(([, score]) => {
                const geMin = minBound.inclusive ? score >= minBound.value : score > minBound.value
                const leMax = maxBound.inclusive ? score <= maxBound.value : score < maxBound.value
                return geMin && leMax
            })
            .sort((a, b) => a[1] - b[1])

        if (!withScores) return matched.map(([member]) => member)
        const flat: string[] = []
        for (const [member, score] of matched) {
            flat.push(member, String(score))
        }
        return flat
    }

    async sortedSetRemoveByScore(
        key: CacheRedisKey<'zset'>,
        min: string | number,
        max: string | number
    ): Promise<number> {
        const existing = this.getLiveEntry(key)
        if (!existing || existing.kind !== 'zset') return 0
        const zset = existing.value as Map<string, number>
        const minBound = parseScoreBound(min, true)
        const maxBound = parseScoreBound(max, false)

        let removed = 0
        for (const [member, score] of zset.entries()) {
            const geMin = minBound.inclusive ? score >= minBound.value : score > minBound.value
            const leMax = maxBound.inclusive ? score <= maxBound.value : score < maxBound.value
            if (geMin && leMax) {
                zset.delete(member)
                removed++
            }
        }
        return removed
    }

    async removeCache(key: CacheRedisKey): Promise<boolean> {
        this.store.delete(key)
        return true
    }

    async clearCache(): Promise<void> {
        this.store.clear()
    }

    async lock(key: CacheRedisKey<'lock'>, lockToken: string, expSeconds: number): Promise<boolean> {
        if (this.getLiveEntry(key)) return false
        this.store.set(key, {
            kind: 'lock',
            value: lockToken,
            expiresAt: Date.now() + expSeconds * 1000
        })
        return true
    }

    async unlock(key: CacheRedisKey<'lock'>, lockToken: string): Promise<boolean> {
        const entry = this.getLiveEntry(key)
        if (!entry || entry.value !== lockToken) return false
        this.store.delete(key)
        return true
    }

    async lockNonce(key: CacheRedisKey<'lock'>, expSeconds: number): Promise<boolean> {
        if (this.getLiveEntry(key)) return false
        this.store.set(key, {
            kind: 'lock',
            value: 'locked',
            expiresAt: Date.now() + expSeconds * 1000
        })
        return true
    }

    reset(): void {
        this.store.clear()
    }
}
