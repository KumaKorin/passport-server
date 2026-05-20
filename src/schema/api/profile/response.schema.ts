import z from 'zod'

// ============================================================
// 共用的 Profile Item 结构
// ============================================================

const profileItemSchema = z.object({
    id: z.string(),
    status: z.string(),
    status_reason: z.string().nullable(),
    user_id: z.string(),
    player_id: z.string().nullable(),
    is_primary: z.boolean(),
    created_at: z.date(),
    player: z
        .object({
            id: z.string(),
            player_name: z.string(),
            player_uuid: z.string(),
            role: z.string(),
            created_at: z.date()
        })
        .optional()
})

export type ProfileItem = z.infer<typeof profileItemSchema>
// ============================================================
// GET /api/v1/profile/list
// ============================================================

export const profileListResponseSchema = z.array(profileItemSchema)

export type ProfileListResponse = z.infer<typeof profileListResponseSchema>

// ============================================================
// GET /api/v1/profile/id/:profile_id
// ============================================================

export const profileDetailResponseSchema = profileItemSchema

export type ProfileDetailResponse = z.infer<typeof profileDetailResponseSchema>

// ============================================================
// PATCH /api/v1/profile/set-primary
// ============================================================

/** 切换主配置文件成功时 data 为 null */
export const profileSetPrimaryResponseSchema = z.null()

export type ProfileSetPrimaryResponse = z.infer<typeof profileSetPrimaryResponseSchema>

// ============================================================
// POST /api/v1/profile/select
// ============================================================

export const profileSelectResponseSchema = z.union([
    z.object({ redirect: z.string() }),
    z.object({ not_authorized: z.boolean() })
])

export type ProfileSelectResponse = z.infer<typeof profileSelectResponseSchema>

// ============================================================
// POST /api/v1/profile/select/fetch-list
// ============================================================

const profileWithAuthSchema = profileItemSchema.extend({
    is_authorized: z.boolean()
})

const profileFetchListPrimarySessionSchema = z.object({
    is_primary: z.literal(true),
    profiles: z.array(profileWithAuthSchema)
})

const profileFetchListNonPrimarySessionSchema = z.object({
    is_primary: z.literal(false),
    profiles: z.array(profileWithAuthSchema)
})

export const profileSelectFetchListResponseSchema = z.union([
    profileFetchListPrimarySessionSchema,
    profileFetchListNonPrimarySessionSchema
])

export type ProfileSelectFetchListResponse = z.infer<typeof profileSelectFetchListResponseSchema>

// ============================================================
// POST /api/v1/profile/authorize
// ============================================================

export const profileAuthorizeResponseSchema = z
    .object({
        redirect_url: z.string().optional()
    })
    .optional()

export type ProfileAuthorizeResponse = z.infer<typeof profileAuthorizeResponseSchema>
