import { processUserRegister } from '@processor/auth.processor'
import { processPlayerCreateWithExisting, processPlayerCreateWithSession } from '@processor/player.processor'
import { runInTransaction } from '@repo/index.repo'
import { createPlayerWithUser } from '@service/player.service'
import { SessionData } from '@service/session.service'
import { verifyBindToken } from '@service/token.service'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { User } from 'generated/prisma/browser'

interface BindArguments {
    new?: { email: string; password: string; OTP?: string }
    existing?: { identifier: string; password: string }
}

export const processPlayerBind = async (
    type: 'new' | 'existing',
    bindToken: string,
    { playerUUID, playerName }: { playerUUID: string; playerName: string },
    args?: BindArguments,
    sessionData?: SessionData
) => {
    logger.debug('processor/bind', 'Processing player bind', { type, playerUUID, bindToken, args })
    try {
        // 第一步：验证绑定令牌
        const verifiedTokenResult = await verifyBindToken(bindToken, playerUUID, playerName)
        if (!verifiedTokenResult.status)
            return structuredReturn(false, verifiedTokenResult.code, verifiedTokenResult.message)

        // 第二步：根据绑定类型处理
        if (type === 'new') {
            if (!args?.new) return structuredReturn(false, 400, 'Missing new user arguments')
            return await processNewUserBind(args.new.email, args.new.password, args.new.OTP, {
                playerUUID,
                playerName
            })
        }

        if (type === 'existing') {
            if (sessionData) {
                return await processPlayerCreateWithSession(sessionData, { playerUUID, playerName })
            }

            if (!args?.existing) return structuredReturn(false, 400, 'Missing existing user arguments')

            return await processPlayerCreateWithExisting(
                { identifier: args.existing.identifier, password: args.existing.password },
                { playerUUID, playerName }
            )
        }

        return structuredReturn(false, 400, 'Invalid bind type')
    } catch (error) {
        logger.error('processor/bind', 'Error processing player bind', error)
        return structuredReturn(false, 500, 'Error processing player bind')
    }
}

export const processNewUserBind = async (
    email: string,
    password: string,
    OTP: string | undefined,
    { playerUUID, playerName }: { playerUUID: string; playerName: string }
) => {
    logger.debug('processor/bind', 'Processing new user bind', { email, playerUUID })

    // 使用 runInTransaction 开启一个事务上下文
    //在这个闭包内的任何 Service/Repo 调用，都会自动共享同一个数据库事务
    return await runInTransaction(async () => {
        try {
            // 1. 先尝试注册用户
            let registerResult

            if (!OTP) {
                // 如果没有OTP，这只是个预检或发送验证码请求，可能不需要事务，但放在这里也无妨
                registerResult = await processUserRegister({ email, password })
                if (!registerResult.status) return registerResult // 直接返回，不抛错则不会回滚，但既然没写库也无所谓
                return structuredReturn(
                    true,
                    200,
                    'User registered successfully, please verify your email before binding'
                )
            }

            // 带 OTP 的注册，这是真正的写操作
            registerResult = await processUserRegister({ email, password }, OTP)
            if (!registerResult.status) {
                // 抛出错误以确保存储过程回滚（如果 processUserRegister 内部做了部分写入）
                throw new Error(registerResult.message)
            }

            const userData = registerResult.data as Omit<User, 'password'>

            // 2. 用户注册成功后，立即尝试创建玩家并绑定
            // 如果这一步失败抛错，上面的 processUserRegister 写入的 User 也会被自动撤销！
            const createPlayerResult = await createPlayerWithUser(playerUUID, playerName, userData.id)

            if (!createPlayerResult.status) {
                logger.warn(
                    'processor/bind',
                    'Failed to create player after user reg, rolling back',
                    createPlayerResult
                )
                // 主动抛出异常，触发 Prisma 事务回滚
                throw new Error(createPlayerResult.message || 'Failed to link player to new user')
            }

            // 3. 全部成功
            return structuredReturn(true, 200, 'User bound successfully', {
                user: registerResult.data,
                player: createPlayerResult.data
            })
        } catch (error) {
            // 捕获到 throw new Error 后，事务已经自动回滚了
            // 这里我们只需要优雅地返回错误信息给前端
            const e = error as Error
            logger.error('processor/bind', 'Transaction aborted inside processNewUserBind', e)
            return structuredReturn(false, 500, 'Error processing new user bind (Transaction Rolled Back)')
        }
    })
}
