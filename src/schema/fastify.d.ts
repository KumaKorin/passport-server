import 'fastify'

import { SessionData } from '@service/session.service'

declare module 'fastify' {
    interface FastifyRequest {
        session?: SessionData
    }
}
