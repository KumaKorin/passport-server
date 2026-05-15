import 'fastify'

import { IntrospectTokenData } from '@service/introspect.service'
import { GuardState } from '@service/passportguard.service'
import { SessionData } from '@service/session.service'
import { BindTokenData } from '@service/token.service'

declare module 'fastify' {
    interface FastifyRequest {
        session?: { token: string; data: SessionData }
        introspect?: { token: string; data: IntrospectTokenData }
        bind?: { token: string; data: BindTokenData }
        app?: { id: string }
        passportGuard?: GuardState

        // Client 将逐步废弃并转到 app 字段，后续将移除 verifiedClient 字段
        verifiedClient?: { name: string; verified: boolean }

        isInternalRequest?: boolean
    }
}
