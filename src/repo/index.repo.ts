import 'dotenv/config'

import { PrismaPg } from '@prisma/adapter-pg'
import { appConfig } from '@util/getConfig.util'

import { PrismaClient } from '../../generated/prisma/client'

const DATABASE_URL = appConfig('DATABASE_URL', 'string', '')
const connectionString = `${DATABASE_URL}`

const adapter = new PrismaPg({ connectionString })
const db = new PrismaClient({ adapter })

process.on('beforeExit', async () => {
    await db.$disconnect()
})

export { db }
