import z from 'zod'

export const profileIdParamsSchema = z.object({
    profile_id: z.string()
})

export type ProfileIdParams = z.infer<typeof profileIdParamsSchema>

export const profileChangePrimaryRequestSchema = z.object({
    profile_id: z.string()
})

export type ProfileChangePrimaryRequest = z.infer<typeof profileChangePrimaryRequestSchema>

export const profileSelectRequestSchema = z.object({
    ticket: z.string(),
    profile_id: z.string()
})

export type ProfileSelectRequest = z.infer<typeof profileSelectRequestSchema>

export const profileAuthorizeAppRequestSchema = z.object({
    ticket: z.string(),
    profile_id: z.string(),
    redirect_url: z.url().optional()
})

export type ProfileAuthorizeAppRequest = z.infer<typeof profileAuthorizeAppRequestSchema>

export const profileSelectFetchListRequestSchema = z.object({
    ticket: z.string()
})

export type ProfileSelectFetchListRequest = z.infer<typeof profileSelectFetchListRequestSchema>
