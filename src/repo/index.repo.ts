import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'
import Redis from 'ioredis'
import { appConfig } from '@util/getConfig.util'

const DATABASE_URL = appConfig('DATABASE_URL', 'string', '')
const connectionString = `${DATABASE_URL}`

const adapter = new PrismaPg({ connectionString })
const db = new PrismaClient({ adapter })

const CACHE_SETTING = {
    host: appConfig('REDIS_HOST', 'string', 'localhost') as string,
    port: appConfig('REDIS_PORT', 'number', 6379) as number,
    db: appConfig('REDIS_DB', 'number', 0) as number,
    password: appConfig('REDIS_PASSWORD', 'string', '') as string
}

const cache = new Redis(CACHE_SETTING)

process.on('beforeExit', async () => {
    await db.$disconnect()
    await cache.quit()
})

export { db, cache }
