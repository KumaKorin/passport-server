export const APP_ACTIONS = ['INTROSPECT', 'GET_TICKET', 'REDEEM_TICKET']
export type AppActions = (typeof APP_ACTIONS)[number]

// TODO：当前尚未实现 appOptions 和 appScope 相关功能，后续实现后完善相关类型定义

// eslint-disable-next-line unused-imports/no-unused-vars
const appScopeResources = {
    user: {
        profile: {
            id: 'Profile ID',
            name: 'Profile 名称',
            role: 'Profile 角色',
            email: 'Profile 面具邮箱',
            realEmail: 'Profile 真实邮箱'
        },
        account: {
            id: 'Account ID',
            username: 'Account 用户名',
            displayName: 'Account 显示名称'
        },
        passport: {
            apps: 'Passport App 资源',
            users: 'Passport User 资源'
        }
    }
} as const

// 递归拍平 key
type FlattenKeys<T, Prefix extends string = ''> = {
    [K in keyof T]: T[K] extends string ? `${Prefix}${K & string}` : FlattenKeys<T[K], `${Prefix}${K & string}.`>
}[keyof T]

export type AppScopeResource = FlattenKeys<typeof appScopeResources>
// "user.profile.id" | "user.profile.name" | "user.profile.role" | ...

export const appScopeActions = ['read', 'edit', 'delete'] as const
export type AppScopeAction = (typeof appScopeActions)[number]

export type AppScope = `${AppScopeResource}:${AppScopeAction}`
// "user.profile.id:read" | "user.profile.id:edit" | ...

// Scope 组，写错 scope 字符串直接编译报错
export const appScopeGroups = {
    ProfileBasic: ['user.profile.id:read', 'user.profile.name:read', 'user.profile.email:read']
} satisfies Record<string, AppScope[]>
