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
        challenge?: { enabled: boolean }

        isInternalRequest?: boolean
    }
}
