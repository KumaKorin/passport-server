import z from 'zod'

export const profileChangePrimary = z.object({
    profile_id: z.string()
})

export type ProfileChangePrimaryRequest = z.infer<typeof profileChangePrimary>
