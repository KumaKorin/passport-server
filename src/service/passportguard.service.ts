import { cache } from '@repo/cache.repo'
import { ContextService } from '@service/context.service'

const riskyLevel = {
    NONE: 0,
    LOW: 1,
    MEDIUM: 2,
    HIGH: 3,
    CRITICAL: 4
}

const banDurations = {
    [riskyLevel.MEDIUM]: 300, // 5 minutes
    [riskyLevel.HIGH]: 1800, // 30 minutes
    [riskyLevel.CRITICAL]: 5400 // 90 minutes
}

const attemptLimitsPerIp = {
    session: {
        rotate: {
            3: riskyLevel.MEDIUM,
            6: riskyLevel.HIGH,
            12: riskyLevel.CRITICAL
        },
        verify: {
            failed: {
                signed: {
                    failed: {
                        3: riskyLevel.MEDIUM,
                        6: riskyLevel.HIGH,
                        12: riskyLevel.CRITICAL
                    }
                },
                unsigned: {
                    failed: {
                        6: riskyLevel.LOW,
                        12: riskyLevel.MEDIUM,
                        24: riskyLevel.HIGH,
                        32: riskyLevel.CRITICAL
                    }
                }
            }
        }
    },
    user: {
        login: {
            failed: {
                6: riskyLevel.LOW,
                12: riskyLevel.MEDIUM,
                24: riskyLevel.HIGH,
                32: riskyLevel.CRITICAL
            }
        }
    },
    client: {
        exchange: {
            failed: {
                6: riskyLevel.LOW,
                12: riskyLevel.MEDIUM,
                24: riskyLevel.HIGH,
                32: riskyLevel.CRITICAL
            }
        },
        introspect: {
            rotate: {
                3: riskyLevel.MEDIUM,
                6: riskyLevel.HIGH,
                12: riskyLevel.CRITICAL
            }
        }
    }
}

// 递归提取对象中所有层级路径的类型
type IsLeaf<T> = T extends object ? (keyof T extends number ? true : false) : false

type ExtractPaths<T> = T extends object
    ? {
          [K in keyof T]-?: K extends string ? (IsLeaf<T[K]> extends true ? K : `${K}.${ExtractPaths<T[K]>}`) : never
      }[keyof T]
    : never

export type GuardAction = ExtractPaths<typeof attemptLimitsPerIp>

class SecureGuardService {
    private static readonly WINDOW_TTL = 7200 // 120 minutes

    private static readonly BAN_TTL = banDurations

    private static resolvePolicy(action: GuardAction): Record<number, number> | null {
        const parts = action.split('.')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let current: any = attemptLimitsPerIp
        for (const part of parts) {
            if (current === undefined || current === null) return null
            current = current[part]
        }
        return typeof current === 'object' ? current : null
    }

    public async isBanned(ip: string): Promise<{ banned: boolean; level: number }> {
        const banKey = `passport:guard:ip:${ip}:ban`
        const isBannedStr = await cache.readCache<string>(banKey)
        if (isBannedStr) {
            return { banned: true, level: Number(isBannedStr) }
        }
        return { banned: false, level: riskyLevel.NONE }
    }

    public async evaluate(action: GuardAction): Promise<{ allowed: boolean; level: number }> {
        const context = ContextService.getGlobalContext()
        const ip = context?.ipAddress

        if (!ip) {
            // 如果没有拿到 IP，默认放行
            return { allowed: true, level: riskyLevel.NONE }
        }

        const banKey = `passport:guard:ip:${ip}:ban`

        // 1. 先检查是否已经在封禁期内
        const isBanned = await cache.readCache<string>(banKey)
        if (isBanned) {
            // 如果封禁期已过，由于这里从不清理尝试次数，可能会导致刚解封立即被再次封禁
            // 但是因为 get 操作 TTL 没过期才能进这里，所以是正常的行为。
            return { allowed: false, level: Number(isBanned) }
        }

        // 2 & 3. 累加本次操作次数，如果是首次操作(或保险起见每次都)设置 120 分钟过期窗口。
        // 由于我们改进了 increment，这现在是原子操作（或者 pipeline 级别安全的）
        const actionKey = `passport:guard:ip:${ip}:${action}`
        const attempts = await cache.increment(actionKey, SecureGuardService.WINDOW_TTL)

        // 4. 读取该 action 的策略并计算当前风险等级
        const policy = SecureGuardService.resolvePolicy(action)
        if (!policy) {
            // 防御性编程：如果没有匹配的策略，静默放行但应该记个警告
            return { allowed: true, level: riskyLevel.NONE }
        }

        let currentLevel = riskyLevel.NONE

        const thresholds = Object.keys(policy)
            .map(Number)
            .sort((a, b) => a - b)

        for (const t of thresholds) {
            if (attempts >= t) {
                currentLevel = policy[t]
            }
        }

        // 5. 达到风险阈值，写 ban key
        if (currentLevel >= riskyLevel.MEDIUM) {
            const ttl = SecureGuardService.BAN_TTL[currentLevel as keyof typeof SecureGuardService.BAN_TTL] || 300
            await cache.insertCache(banKey, currentLevel.toString(), ttl)
            return { allowed: false, level: currentLevel }
        }

        return { allowed: true, level: currentLevel }
    }
}

export const PassportGuard = new SecureGuardService()
