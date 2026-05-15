import z from 'zod'

// ============================================================
// POST /api/v1/auth/register
// ============================================================

/** 注册成功时返回的用户数据 */
const authRegisterUserDataSchema = z.object({
    user_id: z.string(),
    username: z.string(),
    email: z.email()
})

/** 已发送 OTP 验证码 */
const authRegisterOTPSchema = z.object({
    sent_otp: z.literal(true)
})

/** 注册接口返回：用户数据 或 OTP 已发送 */
export const authRegisterResponseSchema = z.union([authRegisterUserDataSchema, authRegisterOTPSchema])

export type AuthRegisterResponse = z.infer<typeof authRegisterResponseSchema>

// ============================================================
// POST /api/v1/auth/login
// ============================================================

export const authLoginResponseSchema = z.object({
    expired_at: z.number()
})

export type AuthLoginResponse = z.infer<typeof authLoginResponseSchema>

// ============================================================
// POST /api/v1/auth/logout
// ============================================================

export const authLogoutResponseSchema = z.object({
    all: z.boolean().optional()
})

export type AuthLogoutResponse = z.infer<typeof authLogoutResponseSchema>

// ============================================================
// GET /api/v1/auth/me
// ============================================================

const authMeProfileSchema = z.object({
    uuid: z.string(),
    player_name: z.string(),
    role: z.string(),
    is_primary: z.boolean(),
    created_at: z.string(),
    user_id: z.string(),
    avatar: z.url().nullable().optional()
})

const authMePrimarySessionSchema = z.object({
    is_primary: z.literal(true),
    profiles: z.array(authMeProfileSchema)
})

const authMeNonPrimarySessionSchema = z.object({
    is_primary: z.literal(false),
    primary_profile: authMeProfileSchema
})

/** 获取当前用户信息 */
export const authMeResponseSchema = z.union([authMePrimarySessionSchema, authMeNonPrimarySessionSchema])

export type AuthMeResponse = z.infer<typeof authMeResponseSchema>

// ============================================================
// GET /api/v1/auth/check
// ============================================================

export const authCheckResponseSchema = z.object({
    is_login: z.boolean()
})

export type AuthCheckResponse = z.infer<typeof authCheckResponseSchema>

// ============================================================
// PATCH /api/v1/auth/settings
// ============================================================

/** 修改 Email 时会触发 OTP 发送 */
export const authSettingsOTPSentResponseSchema = z.object({
    sent_otp: z.literal(true)
})

/** 修改其他字段成功 */
export const authSettingsUpdatedResponseSchema = z.record(z.string(), z.unknown())

export const authSettingsResponseSchema = z.union([
    authSettingsOTPSentResponseSchema,
    authSettingsUpdatedResponseSchema
])

export type AuthSettingsResponse = z.infer<typeof authSettingsResponseSchema>

// ============================================================
// PATCH /api/v1/auth/find-password
// ============================================================

export const authFindPasswordOTPSentResponseSchema = z.object({
    sent_otp: z.literal(true)
})

/** 密码重置成功时 data 为 null */
export const authFindPasswordResponseSchema = z.union([authFindPasswordOTPSentResponseSchema, z.null()])

export type AuthFindPasswordResponse = z.infer<typeof authFindPasswordResponseSchema>

// ============================================================
// POST /api/v1/auth/select-profile
// ============================================================

export const authSelectProfileResponseSchema = z.object({
    redirect: z.string().optional()
})

export type AuthSelectProfileResponse = z.infer<typeof authSelectProfileResponseSchema>
