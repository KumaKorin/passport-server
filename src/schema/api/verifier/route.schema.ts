import { z } from 'zod'

export enum VerifierActions {
    Login = 'login',
    ResetPassword = 'reset_password',
    BindPlayer = 'bind_player',
    Conflict = 'conflict'
}

export const VerifierPayloadSchema = z
    .object({
        token_uuid: z.string().optional().describe('验证票据的UUID'),
        player_name: z.string().describe('游戏内玩家名称'),
        player_uuid: z.string().describe('游戏内玩家UUID'),
        action: z.string().describe('原本在游戏内触发的动作'),
        expire_at: z.union([z.number(), z.string()]).describe('过期时间戳'),

        // 以下字段是由后端根据 next 的状态额外注入的：
        bind_token: z.string().optional().describe('如果 next 为 bind_player，则下发此 token 供前端携带至绑定接口'),
        session: z
            .object({
                sessionToken: z.string().describe('用来种下 passport-session 的真实 Token'),
                expireAt: z.string().describe('Session 到期时间的本地化字符串'),
                isPrimary: z.boolean(),
                profile: z
                    .object({
                        profile_uuid: z.string(),
                        profile_name: z.string(),
                        profile_scope: z.array(z.string()),
                        is_primary: z.boolean()
                    })
                    .optional()
                    .describe('已经绑定的游戏内玩家档案信息')
            })
            .optional()
            .describe('如果 next 为 login (已绑定账号实现免密登录)，则包含 session 对象')
    })
    .catchall(z.unknown())

export const VerifierSchema = z.object({
    next: z.enum(VerifierActions).describe('前端下一步应该进入的流程'),
    payload: VerifierPayloadSchema
})

export type VerifierResponseData = z.infer<typeof VerifierSchema>
export type VerifierPayload = z.infer<typeof VerifierPayloadSchema>
