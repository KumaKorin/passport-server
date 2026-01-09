import 'fastify'

import { IntrospectTokenData } from '@service/introspect.service'
import { SessionData } from '@service/session.service'

declare module 'fastify' {
    interface FastifyRequest {
        session?: { token: string; data: SessionData }
        introspect?: { token: string; data: IntrospectTokenData }
        verifiedClient?: { name: string; verified: boolean }
        bind?: { token: string }
    }
}
