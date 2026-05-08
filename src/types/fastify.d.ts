import 'fastify'

import { IntrospectTokenData } from '@service/introspect.legacy.service'
import { GuardState } from '@service/passportguard.service'
import { SessionData } from '@service/session.service'

declare module 'fastify' {
    interface FastifyRequest {
        session?: { token: string; data: SessionData }
        introspect?: { token: string; data: IntrospectTokenData }
        bind?: { token: string }
        app?: { id: string; action: string; sessionToken?: string }
        passportGuard?: GuardState

        // Client 将逐步废弃并转到 app 字段，后续将移除 verifiedClient 字段
        verifiedClient?: { name: string; verified: boolean }
    }
}
