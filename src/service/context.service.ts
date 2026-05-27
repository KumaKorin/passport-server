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
