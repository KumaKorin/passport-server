import { AsyncLocalStorage } from 'node:async_hooks'

interface GlobalContextType {
    isAdminOperation?: boolean
    operatorId?: string

    ipAddress?: string
    userAgent?: string
    userId?: string
    profileId?: string
    challengeEnabled?: boolean
    challengeVerified?: boolean
    requestId: string
}

class ContextServiceClass {
    private globalContext: AsyncLocalStorage<GlobalContextType>

    constructor() {
        this.globalContext = new AsyncLocalStorage<GlobalContextType>()
    }

    public runInGlobalContext<T>(ctx: GlobalContextType, fn: () => T): T {
        return this.globalContext.run(ctx, fn)
    }

    /**
     * 将当前异步上下文永久绑定到指定的 store。
     * 与 run() 不同，enterWith() 的作用域覆盖整个请求生命周期（包括后续的 hook 和路由处理器）。
     * 每个 HTTP 请求来自独立的 I/O 事件，拥有独立的异步上下文，因此不会产生并发污染。
     */
    public enterWith(ctx: GlobalContextType): void {
        this.globalContext.enterWith(ctx)
    }

    public getGlobalContext(): GlobalContextType | undefined {
        return this.globalContext.getStore()
    }

    public setGlobalContext(partial: Partial<GlobalContextType>): void {
        const current = this.globalContext.getStore()
        if (current) {
            Object.assign(current, partial)
        }
    }
}

export const ContextService = new ContextServiceClass()
