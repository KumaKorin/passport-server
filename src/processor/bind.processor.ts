import { verifyBindToken } from '@service/token.service'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

interface BindArguments {
    new?: { email: string; password: string; OTP: string }
    existing?: { email: string; password: string }
}

// WIP: 完成玩家绑定处理器
export const processPlayerBind = async (
    type: 'new' | 'existing',
    bindToken: string,
    { playerUUID, playerName }: { playerUUID: string; playerName: string },
    args?: BindArguments
) => {
    logger.debug('processor/bind', 'Processing player bind', { type, playerUUID, bindToken, args })
    try {
        // 第一步：验证绑定令牌
        const verifiedTokenResult = await verifyBindToken(bindToken, playerUUID, playerName)
        if (!verifiedTokenResult.status)
            return structuredReturn(false, verifiedTokenResult.code, verifiedTokenResult.message)
    } catch (error) {
        logger.error('processor/bind', 'Error processing player bind', error)
        return structuredReturn(false, 500, 'Error processing player bind')
    }
}

// TODO: 完成新用户绑定流程(processNewUserBind, processExistingUserBind)

// export const processNewUserBind = async (
//     email: string,
//     password: string,
//     OTP?: string,
//     { playerUUID, playerName }: { playerUUID: string; playerName: string }
// ) => {
//     logger.debug('processor/bind', 'Processing new user bind', { email, playerUUID })
//     try {
//         if (!OTP) {
//             const sendResult = await processUserRegister({ email, password })
//             if (!sendResult.status) return structuredReturn(false, sendResult.code, sendResult.message)

//             return structuredReturn(true, 200, 'User registered successfully, please verify your email before binding')
//         }

//         const registerResult = await processUserRegister({ email, password }, OTP)
//     } catch (error) {
//         logger.error('processor/bind', 'Error processing new user bind', error)
//         return structuredReturn(false, 500, 'Error processing new user bind')
//     }
// }
