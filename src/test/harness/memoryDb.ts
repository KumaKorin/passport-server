import type {
    App,
    AuditLog,
    Pairwise,
    Player,
    Prisma,
    Profile,
    ProfileAuthorizedApp,
    SecurityAuditLog,
    SiteOptions,
    User,
    UserAuthorizedApp
} from '@generated/prisma/browser'
import { AppStatus, PlayerRole, ProfileStatus, SubjectType, UserGlobalRole, UserStatus } from '@generated/prisma/enums'
import { v7 as uuidv7 } from 'uuid'

/**
 * 与 Prisma 生成的模型严格对齐的行类型映射。
 * 只要 schema.prisma 增删改表或字段并执行 `prisma generate`，此处会立刻报编译期类型错误。
 */
export interface ModelRowMap {
    user: User
    player: Player
    profile: Profile
    app: App
    userAuthorizedApp: UserAuthorizedApp
    profileAuthorizedApp: ProfileAuthorizedApp
    pairwise: Pairwise
    auditLog: AuditLog
    securityAuditLog: SecurityAuditLog
    siteOptions: SiteOptions
}

export type TableName = keyof ModelRowMap

type AssertExactKeys<A, B> = [Exclude<A, B>] extends [never] ? ([Exclude<B, A>] extends [never] ? true : never) : never

// 编译期断言：MemoryDb 必须 100% 覆盖 schema.prisma 中声明的所有 Model
type _AssertAllPrismaModelsCovered = AssertExactKeys<TableName, Uncapitalize<Prisma.ModelName>>
const _allPrismaModelsCovered: _AssertAllPrismaModelsCovered = true
void _allPrismaModelsCovered

type UnknownRecord = Record<string, unknown>
type OrderDir = 'asc' | 'desc'
type OrderByClause = Record<string, OrderDir>

interface PrismaLikeError extends Error {
    code: string
    meta?: Record<string, unknown>
}

type RelationDef<From extends TableName> = {
    [To in TableName]: {
        target: To
        type: 'one' | 'many'
        localField: keyof ModelRowMap[From]
        foreignField: keyof ModelRowMap[To]
    }
}[TableName]

type AnyRelationDef = {
    [From in TableName]: RelationDef<From>
}[TableName]

interface ConnectResolver<From extends TableName> {
    target: TableName
    fkField: keyof ModelRowMap[From]
}

interface TableSchema<K extends TableName> {
    uniqueSets: readonly (readonly (keyof ModelRowMap[K])[])[]
    compositeWhereKeys?: Record<string, readonly (keyof ModelRowMap[K])[]>
    relations?: Record<string, RelationDef<K>>
    connectResolvers?: Record<string, ConnectResolver<K>>
    buildRow: (input: Partial<ModelRowMap[K]>, nextSeq: () => number) => ModelRowMap[K]
}

type TableSchemaMap = {
    [K in TableName]: TableSchema<K>
}

const isRecord = (val: unknown): val is UnknownRecord =>
    typeof val === 'object' && val !== null && !Array.isArray(val) && !(val instanceof Date)

const createPrismaError = (code: string, message: string, meta?: Record<string, unknown>): PrismaLikeError => {
    const err = new Error(message) as PrismaLikeError
    err.code = code
    err.meta = meta
    return err
}

const cloneValue = <T>(val: T): T => {
    if (val === null || val === undefined || typeof val !== 'object') return val
    if (val instanceof Date) return new Date(val.getTime()) as T
    if (Array.isArray(val)) return val.map((item) => cloneValue(item)) as T
    const out: UnknownRecord = {}
    for (const [k, v] of Object.entries(val as UnknownRecord)) {
        out[k] = cloneValue(v)
    }
    return out as T
}

const getField = (row: object, key: string | number | symbol): unknown => (row as UnknownRecord)[String(key)]

const TABLE_SCHEMAS: TableSchemaMap = {
    user: {
        uniqueSets: [['id'], ['email'], ['username']],
        relations: {
            profiles: { target: 'profile', type: 'many', localField: 'id', foreignField: 'userId' },
            ownedApps: { target: 'app', type: 'many', localField: 'id', foreignField: 'createdByUserId' },
            userAuthorizedApps: {
                target: 'userAuthorizedApp',
                type: 'many',
                localField: 'id',
                foreignField: 'userId'
            },
            pairwises: { target: 'pairwise', type: 'many', localField: 'id', foreignField: 'userId' },
            auditLogs: { target: 'auditLog', type: 'many', localField: 'id', foreignField: 'userId' },
            operatedAuditLogs: { target: 'auditLog', type: 'many', localField: 'id', foreignField: 'operatorId' }
        },
        buildRow: (input): User => {
            const now = new Date()
            return {
                id: input.id ?? uuidv7(),
                status: input.status ?? UserStatus.active,
                statusReason: input.statusReason ?? null,
                email: input.email ?? '',
                username: input.username ?? '',
                displayName: input.displayName ?? input.username ?? '',
                globalRole: input.globalRole ?? UserGlobalRole.member,
                password: input.password ?? '',
                userOptions: input.userOptions ?? {},
                createdAt: input.createdAt ?? now,
                updatedAt: input.updatedAt ?? now,
                lastLoginAt: input.lastLoginAt ?? null,
                deletedAt: input.deletedAt ?? null
            }
        }
    },
    player: {
        uniqueSets: [['id'], ['uuid']],
        relations: {
            profile: { target: 'profile', type: 'one', localField: 'id', foreignField: 'playerId' }
        },
        buildRow: (input): Player => {
            const now = new Date()
            return {
                id: input.id ?? uuidv7(),
                uuid: input.uuid ?? '',
                playerName: input.playerName ?? '',
                role: input.role ?? PlayerRole.member,
                createdAt: input.createdAt ?? now,
                updatedAt: input.updatedAt ?? now
            }
        }
    },
    profile: {
        uniqueSets: [['id'], ['playerId']],
        connectResolvers: {
            user: { target: 'user', fkField: 'userId' },
            player: { target: 'player', fkField: 'playerId' }
        },
        relations: {
            user: { target: 'user', type: 'one', localField: 'userId', foreignField: 'id' },
            player: { target: 'player', type: 'one', localField: 'playerId', foreignField: 'id' },
            profileAuthorizedApps: {
                target: 'profileAuthorizedApp',
                type: 'many',
                localField: 'id',
                foreignField: 'profileId'
            },
            pairwises: { target: 'pairwise', type: 'many', localField: 'id', foreignField: 'profileId' },
            auditLogs: { target: 'auditLog', type: 'many', localField: 'id', foreignField: 'profileId' }
        },
        buildRow: (input): Profile => {
            const now = new Date()
            return {
                id: input.id ?? uuidv7(),
                status: input.status ?? ProfileStatus.active,
                statusReason: input.statusReason ?? null,
                userId: input.userId ?? '',
                playerId: input.playerId ?? null,
                isPrimary: input.isPrimary ?? false,
                createdAt: input.createdAt ?? now,
                updatedAt: input.updatedAt ?? now,
                deletedAt: input.deletedAt ?? null
            }
        }
    },
    app: {
        uniqueSets: [['id'], ['secret']],
        connectResolvers: {
            createdBy: { target: 'user', fkField: 'createdByUserId' }
        },
        relations: {
            createdBy: { target: 'user', type: 'one', localField: 'createdByUserId', foreignField: 'id' },
            userAuthorizedApps: {
                target: 'userAuthorizedApp',
                type: 'many',
                localField: 'id',
                foreignField: 'appId'
            },
            profileAuthorizedApps: {
                target: 'profileAuthorizedApp',
                type: 'many',
                localField: 'id',
                foreignField: 'appId'
            },
            pairwises: { target: 'pairwise', type: 'many', localField: 'id', foreignField: 'appId' }
        },
        buildRow: (input): App => {
            const now = new Date()
            return {
                id: input.id ?? uuidv7(),
                status: input.status ?? AppStatus.active,
                subjectType: input.subjectType ?? SubjectType.user,
                secret: input.secret ?? '',
                name: input.name ?? '',
                description: input.description ?? null,
                appIcon: input.appIcon ?? null,
                appUrl: input.appUrl ?? null,
                callbackUrls: input.callbackUrls ?? [],
                pairwise: input.pairwise ?? true,
                scopes: input.scopes ?? ['passport:identity:none'],
                isInternal: input.isInternal ?? false,
                createdAt: input.createdAt ?? now,
                updatedAt: input.updatedAt ?? now,
                deletedAt: input.deletedAt ?? null,
                createdByUserId: input.createdByUserId ?? null
            }
        }
    },
    userAuthorizedApp: {
        uniqueSets: [['userId', 'appId']],
        compositeWhereKeys: {
            userId_appId: ['userId', 'appId']
        },
        connectResolvers: {
            user: { target: 'user', fkField: 'userId' },
            app: { target: 'app', fkField: 'appId' }
        },
        relations: {
            user: { target: 'user', type: 'one', localField: 'userId', foreignField: 'id' },
            app: { target: 'app', type: 'one', localField: 'appId', foreignField: 'id' }
        },
        buildRow: (input): UserAuthorizedApp => ({
            userId: input.userId ?? '',
            appId: input.appId ?? '',
            createdAt: input.createdAt ?? new Date()
        })
    },
    profileAuthorizedApp: {
        uniqueSets: [['profileId', 'appId']],
        compositeWhereKeys: {
            profileId_appId: ['profileId', 'appId']
        },
        connectResolvers: {
            profile: { target: 'profile', fkField: 'profileId' },
            app: { target: 'app', fkField: 'appId' }
        },
        relations: {
            profile: { target: 'profile', type: 'one', localField: 'profileId', foreignField: 'id' },
            app: { target: 'app', type: 'one', localField: 'appId', foreignField: 'id' }
        },
        buildRow: (input): ProfileAuthorizedApp => ({
            profileId: input.profileId ?? '',
            appId: input.appId ?? '',
            createdAt: input.createdAt ?? new Date()
        })
    },
    pairwise: {
        uniqueSets: [['id'], ['profileId', 'appId'], ['userId', 'appId']],
        compositeWhereKeys: {
            uniq_profile_app: ['profileId', 'appId'],
            uniq_user_app: ['userId', 'appId']
        },
        connectResolvers: {
            app: { target: 'app', fkField: 'appId' },
            profile: { target: 'profile', fkField: 'profileId' },
            user: { target: 'user', fkField: 'userId' }
        },
        relations: {
            app: { target: 'app', type: 'one', localField: 'appId', foreignField: 'id' },
            profile: { target: 'profile', type: 'one', localField: 'profileId', foreignField: 'id' },
            user: { target: 'user', type: 'one', localField: 'userId', foreignField: 'id' }
        },
        buildRow: (input): Pairwise => {
            const now = new Date()
            return {
                id: input.id ?? uuidv7(),
                subjectType: input.subjectType ?? SubjectType.user,
                appId: input.appId ?? '',
                profileId: input.profileId ?? null,
                userId: input.userId ?? null,
                createdAt: input.createdAt ?? now,
                updatedAt: input.updatedAt ?? now
            }
        }
    },
    auditLog: {
        uniqueSets: [['id']],
        relations: {
            user: { target: 'user', type: 'one', localField: 'userId', foreignField: 'id' },
            profile: { target: 'profile', type: 'one', localField: 'profileId', foreignField: 'id' },
            operator: { target: 'user', type: 'one', localField: 'operatorId', foreignField: 'id' }
        },
        buildRow: (input, nextSeq): AuditLog => ({
            id: input.id ?? nextSeq(),
            action: input.action ?? '',
            details: input.details ?? null,
            timestamp: input.timestamp ?? new Date(),
            ipAddress: input.ipAddress ?? null,
            userAgent: input.userAgent ?? null,
            requestId: input.requestId ?? null,
            userId: input.userId ?? null,
            profileId: input.profileId ?? null,
            operatorId: input.operatorId ?? null
        })
    },
    securityAuditLog: {
        uniqueSets: [['id']],
        buildRow: (input, nextSeq): SecurityAuditLog => ({
            id: input.id ?? nextSeq(),
            action: input.action ?? '',
            details: input.details ?? null,
            timestamp: input.timestamp ?? new Date(),
            ipAddress: input.ipAddress ?? null,
            userAgent: input.userAgent ?? null,
            requestId: input.requestId ?? null
        })
    },
    siteOptions: {
        uniqueSets: [['key']],
        buildRow: (input): SiteOptions => ({
            key: input.key ?? '',
            value: input.value ?? ''
        })
    }
}

interface QueryArgs {
    where?: UnknownRecord
    select?: UnknownRecord
    include?: UnknownRecord
    orderBy?: OrderByClause | OrderByClause[]
    skip?: number
    take?: number
}

interface CreateArgs<K extends TableName> {
    data: Partial<ModelRowMap[K]> & UnknownRecord
    select?: UnknownRecord
    include?: UnknownRecord
}

interface UpdateArgs<K extends TableName> {
    where: UnknownRecord
    data: Partial<ModelRowMap[K]> & UnknownRecord
    select?: UnknownRecord
    include?: UnknownRecord
}

interface UpsertArgs<K extends TableName> {
    where: UnknownRecord
    create: Partial<ModelRowMap[K]> & UnknownRecord
    update: Partial<ModelRowMap[K]> & UnknownRecord
    select?: UnknownRecord
    include?: UnknownRecord
}

interface GroupByArgs<K extends TableName> {
    by: (keyof ModelRowMap[K])[]
    where?: UnknownRecord
    _count?: Record<string, boolean> | boolean
}

export interface MemoryModelDelegate<K extends TableName> {
    findUnique: (args: {
        where: UnknownRecord
        select?: UnknownRecord
        include?: UnknownRecord
    }) => Promise<ModelRowMap[K] | null>
    findFirst: (args?: QueryArgs) => Promise<ModelRowMap[K] | null>
    findMany: (args?: QueryArgs) => Promise<ModelRowMap[K][]>
    create: (args: CreateArgs<K>) => Promise<ModelRowMap[K]>
    update: (args: UpdateArgs<K>) => Promise<ModelRowMap[K]>
    updateMany: (args: {
        where?: UnknownRecord
        data: Partial<ModelRowMap[K]> & UnknownRecord
    }) => Promise<{ count: number }>
    upsert: (args: UpsertArgs<K>) => Promise<ModelRowMap[K]>
    delete: (args: { where: UnknownRecord }) => Promise<ModelRowMap[K]>
    deleteMany: (args?: { where?: UnknownRecord }) => Promise<{ count: number }>
    count: (args?: { where?: UnknownRecord }) => Promise<number>
    groupBy: (args: GroupByArgs<K>) => Promise<UnknownRecord[]>
}

type TableStore = {
    [K in TableName]: ModelRowMap[K][]
}

/**
 * 离线测试用内存版 Prisma Client：
 * - 表结构与字段严格对齐 `@generated/prisma/browser` 生成的模型类型，无 `any`
 * - 仅替代最底层数据库存储，让 repo / service / processor / controller / hook 全部跑真实代码
 */
export class MemoryDb {
    private tables: TableStore = {
        user: [],
        player: [],
        profile: [],
        app: [],
        userAuthorizedApp: [],
        profileAuthorizedApp: [],
        pairwise: [],
        auditLog: [],
        securityAuditLog: [],
        siteOptions: []
    }

    private seq: Record<'auditLog' | 'securityAuditLog', number> = {
        auditLog: 0,
        securityAuditLog: 0
    }

    readonly user: MemoryModelDelegate<'user'> = this.createDelegate('user')
    readonly player: MemoryModelDelegate<'player'> = this.createDelegate('player')
    readonly profile: MemoryModelDelegate<'profile'> = this.createDelegate('profile')
    readonly app: MemoryModelDelegate<'app'> = this.createDelegate('app')
    readonly userAuthorizedApp: MemoryModelDelegate<'userAuthorizedApp'> = this.createDelegate('userAuthorizedApp')
    readonly profileAuthorizedApp: MemoryModelDelegate<'profileAuthorizedApp'> =
        this.createDelegate('profileAuthorizedApp')
    readonly pairwise: MemoryModelDelegate<'pairwise'> = this.createDelegate('pairwise')
    readonly auditLog: MemoryModelDelegate<'auditLog'> = this.createDelegate('auditLog')
    readonly securityAuditLog: MemoryModelDelegate<'securityAuditLog'> = this.createDelegate('securityAuditLog')
    readonly siteOptions: MemoryModelDelegate<'siteOptions'> = this.createDelegate('siteOptions')

    reset(): void {
        this.tables.user = []
        this.tables.player = []
        this.tables.profile = []
        this.tables.app = []
        this.tables.userAuthorizedApp = []
        this.tables.profileAuthorizedApp = []
        this.tables.pairwise = []
        this.tables.auditLog = []
        this.tables.securityAuditLog = []
        this.tables.siteOptions = []
        this.seq.auditLog = 0
        this.seq.securityAuditLog = 0
    }

    async $transaction<T>(callback: (tx: MemoryDb) => Promise<T>): Promise<T> {
        return callback(this)
    }

    async $disconnect(): Promise<void> {
        // no-op
    }

    private nextSeq(model: TableName): number {
        if (model === 'auditLog' || model === 'securityAuditLog') {
            this.seq[model] += 1
            return this.seq[model]
        }
        return 0
    }

    private resolveInputData<K extends TableName>(model: K, rawData: UnknownRecord): Partial<ModelRowMap[K]> {
        const schema = TABLE_SCHEMAS[model]
        const resolved: UnknownRecord = {}

        for (const [key, val] of Object.entries(rawData)) {
            if (val === undefined) continue
            const connector = schema.connectResolvers?.[key]
            if (connector && isRecord(val) && isRecord(val.connect)) {
                const connectWhere = val.connect
                const targetRows = this.tables[connector.target] as object[]
                const targetRow = targetRows.find((r) => this.matchesWhere(connector.target, r, connectWhere))
                if (!targetRow) {
                    throw createPrismaError('P2025', `Related ${connector.target} record not found for connect`)
                }
                resolved[String(connector.fkField)] = getField(targetRow, 'id')
            } else {
                resolved[key] = cloneValue(val)
            }
        }

        return resolved as Partial<ModelRowMap[K]>
    }

    private checkUniqueConstraints<K extends TableName>(model: K, candidate: ModelRowMap[K], ignoreRow?: object): void {
        const schema = TABLE_SCHEMAS[model]
        const rows = this.tables[model] as object[]

        for (const fields of schema.uniqueSets) {
            if (fields.some((f) => getField(candidate, f) === null || getField(candidate, f) === undefined)) continue
            const conflict = rows.find(
                (row) => row !== ignoreRow && fields.every((f) => getField(row, f) === getField(candidate, f))
            )
            if (conflict) {
                throw createPrismaError(
                    'P2002',
                    `Unique constraint failed on ${model}(${fields.map(String).join(', ')})`,
                    { target: fields.map(String) }
                )
            }
        }
    }

    private matchesFilter(val: unknown, cond: unknown): boolean {
        if (cond === undefined) return true
        if (cond === null) return val === null || val === undefined
        if (cond instanceof Date) {
            return val instanceof Date ? val.getTime() === cond.getTime() : val === cond
        }
        if (!isRecord(cond)) return val === cond

        const insensitive = cond.mode === 'insensitive'
        const norm = (x: unknown): unknown => (insensitive && typeof x === 'string' ? x.toLowerCase() : x)

        if ('equals' in cond && norm(val) !== norm(cond.equals)) return false
        if ('not' in cond && this.matchesFilter(val, cond.not)) return false
        if ('in' in cond && Array.isArray(cond.in)) {
            const arr = cond.in.map(norm)
            if (!arr.includes(norm(val))) return false
        }
        if ('notIn' in cond && Array.isArray(cond.notIn)) {
            const arr = cond.notIn.map(norm)
            if (arr.includes(norm(val))) return false
        }
        if ('contains' in cond) {
            if (typeof val !== 'string' || typeof cond.contains !== 'string') return false
            if (!String(norm(val)).includes(String(norm(cond.contains)))) return false
        }
        if ('startsWith' in cond) {
            if (typeof val !== 'string' || typeof cond.startsWith !== 'string') return false
            if (!String(norm(val)).startsWith(String(norm(cond.startsWith)))) return false
        }
        if ('endsWith' in cond) {
            if (typeof val !== 'string' || typeof cond.endsWith !== 'string') return false
            if (!String(norm(val)).endsWith(String(norm(cond.endsWith)))) return false
        }

        const toComparable = (x: unknown): number | string | null => {
            if (x instanceof Date) return x.getTime()
            if (typeof x === 'number' || typeof x === 'string') return x
            return null
        }

        const a = toComparable(val)
        if ('gte' in cond) {
            const b = toComparable(cond.gte)
            if (a === null || b === null || a < b) return false
        }
        if ('gt' in cond) {
            const b = toComparable(cond.gt)
            if (a === null || b === null || a <= b) return false
        }
        if ('lte' in cond) {
            const b = toComparable(cond.lte)
            if (a === null || b === null || a > b) return false
        }
        if ('lt' in cond) {
            const b = toComparable(cond.lt)
            if (a === null || b === null || a >= b) return false
        }

        return true
    }

    private matchesWhere(model: TableName, row: object, where?: UnknownRecord): boolean {
        if (!where) return true
        const schema = TABLE_SCHEMAS[model]

        for (const [key, cond] of Object.entries(where)) {
            if (cond === undefined) continue
            if (key === 'AND') {
                const list = (Array.isArray(cond) ? cond : [cond]).filter(isRecord)
                if (!list.every((sub) => this.matchesWhere(model, row, sub))) return false
                continue
            }
            if (key === 'OR') {
                const list = (Array.isArray(cond) ? cond : [cond]).filter(isRecord)
                if (!list.some((sub) => this.matchesWhere(model, row, sub))) return false
                continue
            }
            if (key === 'NOT') {
                const list = (Array.isArray(cond) ? cond : [cond]).filter(isRecord)
                if (list.some((sub) => this.matchesWhere(model, row, sub))) return false
                continue
            }

            const compositeFields = schema.compositeWhereKeys?.[key]
            if (compositeFields && isRecord(cond)) {
                for (const field of compositeFields) {
                    if (getField(row, field) !== cond[String(field)]) return false
                }
                continue
            }

            const rel = schema.relations?.[key]
            if (rel && isRecord(cond)) {
                const targetRows = this.tables[rel.target] as object[]
                if (rel.type === 'one') {
                    const fkVal = getField(row, rel.localField)
                    if (fkVal === null || fkVal === undefined) return false
                    const targetRow = targetRows.find((t) => getField(t, rel.foreignField) === fkVal)
                    if (!targetRow || !this.matchesWhere(rel.target, targetRow, cond)) return false
                } else {
                    const children = targetRows.filter(
                        (t) => getField(t, rel.foreignField) === getField(row, rel.localField)
                    )
                    if ('some' in cond && isRecord(cond.some)) {
                        const subWhere = cond.some
                        if (!children.some((c) => this.matchesWhere(rel.target, c, subWhere))) return false
                    }
                    if ('none' in cond && isRecord(cond.none)) {
                        const subWhere = cond.none
                        if (children.some((c) => this.matchesWhere(rel.target, c, subWhere))) return false
                    }
                }
                continue
            }

            if (!this.matchesFilter(getField(row, key), cond)) return false
        }

        return true
    }

    private computeCount(model: TableName, row: object, spec: unknown): UnknownRecord {
        const schema = TABLE_SCHEMAS[model]
        const select = isRecord(spec) && isRecord(spec.select) ? spec.select : isRecord(spec) ? spec : {}
        const out: UnknownRecord = {}

        for (const [relName, relSpec] of Object.entries(select)) {
            if (!relSpec) continue
            const rel = schema.relations?.[relName]
            if (!rel) continue
            const where = isRecord(relSpec) && isRecord(relSpec.where) ? relSpec.where : undefined
            const targetRows = this.tables[rel.target] as object[]
            out[relName] = targetRows.filter(
                (t) =>
                    getField(t, rel.foreignField) === getField(row, rel.localField) &&
                    this.matchesWhere(rel.target, t, where)
            ).length
        }

        return out
    }

    private resolveRelation(rel: AnyRelationDef, row: object, subSpec?: unknown): unknown {
        const localVal = getField(row, rel.localField)
        const subArgs = isRecord(subSpec)
            ? {
                  select: isRecord(subSpec.select) ? subSpec.select : undefined,
                  include: isRecord(subSpec.include) ? subSpec.include : undefined,
                  where: isRecord(subSpec.where) ? subSpec.where : undefined,
                  orderBy: subSpec.orderBy as OrderByClause | OrderByClause[] | undefined
              }
            : undefined

        const targetRows = this.tables[rel.target] as object[]
        if (rel.type === 'one') {
            if (localVal === null || localVal === undefined) return null
            const target = targetRows.find((t) => getField(t, rel.foreignField) === localVal)
            return target ? this.projectRow(rel.target, target, subArgs) : null
        }

        let matched = targetRows.filter(
            (t) => getField(t, rel.foreignField) === localVal && this.matchesWhere(rel.target, t, subArgs?.where)
        )
        if (subArgs?.orderBy) {
            matched = this.applyOrderBy(matched, subArgs.orderBy)
        }
        return matched.map((t) => this.projectRow(rel.target, t, subArgs))
    }

    private projectRow<T extends object>(
        model: TableName,
        row: T,
        args?: { select?: UnknownRecord; include?: UnknownRecord }
    ): T {
        const schema = TABLE_SCHEMAS[model]

        if (args?.select) {
            const out: UnknownRecord = {}
            for (const [key, spec] of Object.entries(args.select)) {
                if (!spec) continue
                if (key === '_count') {
                    out._count = this.computeCount(model, row, spec)
                } else if (schema.relations?.[key]) {
                    out[key] = this.resolveRelation(schema.relations[key], row, spec === true ? undefined : spec)
                } else {
                    out[key] = cloneValue(getField(row, key))
                }
            }
            return out as T
        }

        const out = cloneValue(row) as UnknownRecord
        if (args?.include) {
            for (const [key, spec] of Object.entries(args.include)) {
                if (!spec) continue
                if (key === '_count') {
                    out._count = this.computeCount(model, row, spec)
                } else if (schema.relations?.[key]) {
                    out[key] = this.resolveRelation(schema.relations[key], row, spec === true ? undefined : spec)
                }
            }
        }
        return out as T
    }

    private applyOrderBy<T extends object>(rows: T[], orderBy: OrderByClause | OrderByClause[]): T[] {
        const clauses = Array.isArray(orderBy) ? orderBy : [orderBy]
        return [...rows].sort((a, b) => {
            for (const clause of clauses) {
                for (const [field, dir] of Object.entries(clause)) {
                    const rawA = getField(a, field)
                    const rawB = getField(b, field)
                    const av = rawA instanceof Date ? rawA.getTime() : rawA
                    const bv = rawB instanceof Date ? rawB.getTime() : rawB
                    if (av === bv) continue
                    if (av === null || av === undefined) return dir === 'asc' ? -1 : 1
                    if (bv === null || bv === undefined) return dir === 'asc' ? 1 : -1
                    const cmp = String(av) < String(bv) ? -1 : 1
                    return dir === 'desc' ? -cmp : cmp
                }
            }
            return 0
        })
    }

    private createDelegate<K extends TableName>(model: K): MemoryModelDelegate<K> {
        const schema = TABLE_SCHEMAS[model]

        return {
            findUnique: async (args) => {
                const found = this.tables[model].find((r) => this.matchesWhere(model, r, args.where))
                return found ? this.projectRow(model, found, args) : null
            },

            findFirst: async (args) => {
                let matched = this.tables[model].filter((r) => this.matchesWhere(model, r, args?.where))
                if (args?.orderBy) matched = this.applyOrderBy(matched, args.orderBy)
                const first = matched[0]
                return first ? this.projectRow(model, first, args) : null
            },

            findMany: async (args) => {
                let matched = this.tables[model].filter((r) => this.matchesWhere(model, r, args?.where))
                if (args?.orderBy) matched = this.applyOrderBy(matched, args.orderBy)
                if (args?.skip !== undefined) matched = matched.slice(args.skip)
                if (args?.take !== undefined) matched = matched.slice(0, args.take)
                return matched.map((r) => this.projectRow(model, r, args))
            },

            create: async (args) => {
                const resolved = this.resolveInputData(model, args.data)
                const row = schema.buildRow(resolved, () => this.nextSeq(model))
                this.checkUniqueConstraints(model, row)
                this.tables[model].push(row)
                return this.projectRow(model, row, args)
            },

            update: async (args) => {
                const target = this.tables[model].find((r) => this.matchesWhere(model, r, args.where))
                if (!target) {
                    throw createPrismaError('P2025', `Record to update not found in ${model}`)
                }
                const resolved = this.resolveInputData(model, args.data)
                const candidate = {
                    ...target,
                    ...resolved,
                    ...('updatedAt' in target ? { updatedAt: getField(resolved, 'updatedAt') ?? new Date() } : {})
                } as ModelRowMap[K]
                this.checkUniqueConstraints(model, candidate, target)
                Object.assign(target, candidate)
                return this.projectRow(model, target, args)
            },

            updateMany: async (args) => {
                const matched = this.tables[model].filter((r) => this.matchesWhere(model, r, args.where))
                const resolved = this.resolveInputData(model, args.data)
                for (const row of matched) {
                    Object.assign(row, resolved, 'updatedAt' in row ? { updatedAt: new Date() } : {})
                }
                return { count: matched.length }
            },

            upsert: async (args) => {
                const existing = this.tables[model].find((r) => this.matchesWhere(model, r, args.where))
                if (existing) {
                    const resolved = this.resolveInputData(model, args.update)
                    if (Object.keys(resolved).length > 0) {
                        const candidate = {
                            ...existing,
                            ...resolved,
                            ...('updatedAt' in existing ? { updatedAt: new Date() } : {})
                        } as ModelRowMap[K]
                        this.checkUniqueConstraints(model, candidate, existing)
                        Object.assign(existing, candidate)
                    }
                    return this.projectRow(model, existing, args)
                }
                const resolved = this.resolveInputData(model, args.create)
                const row = schema.buildRow(resolved, () => this.nextSeq(model))
                this.checkUniqueConstraints(model, row)
                this.tables[model].push(row)
                return this.projectRow(model, row, args)
            },

            delete: async (args) => {
                const idx = this.tables[model].findIndex((r) => this.matchesWhere(model, r, args.where))
                if (idx === -1) {
                    throw createPrismaError('P2025', `Record to delete not found in ${model}`)
                }
                const [removed] = this.tables[model].splice(idx, 1)
                return cloneValue(removed)
            },

            deleteMany: async (args) => {
                const before = this.tables[model].length
                const remaining = this.tables[model].filter((r) => !this.matchesWhere(model, r, args?.where))
                this.tables[model].splice(0, this.tables[model].length, ...remaining)
                return { count: before - remaining.length }
            },

            count: async (args) => {
                return this.tables[model].filter((r) => this.matchesWhere(model, r, args?.where)).length
            },

            groupBy: async (args) => {
                const matched = this.tables[model].filter((r) => this.matchesWhere(model, r, args.where))
                const groups = new Map<string, { keyObj: UnknownRecord; count: number }>()
                for (const row of matched) {
                    const keyObj: UnknownRecord = {}
                    for (const field of args.by) {
                        keyObj[String(field)] = getField(row, field)
                    }
                    const k = JSON.stringify(keyObj)
                    const g = groups.get(k)
                    if (g) g.count++
                    else groups.set(k, { keyObj, count: 1 })
                }
                return Array.from(groups.values()).map(({ keyObj, count }) => {
                    const item: UnknownRecord = { ...keyObj }
                    if (args._count === true) {
                        item._count = count
                    } else if (isRecord(args._count)) {
                        item._count = Object.fromEntries(Object.keys(args._count).map((f) => [f, count]))
                    }
                    return item
                })
            }
        }
    }
}
