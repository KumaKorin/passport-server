import { processIntrospectTokenGeneration } from '@processor/introspect.processor'
import { cache } from '@repo/cache.repo'
import { UserRegistrationData } from '@schema/auth.schema'
import { verifyPasswd } from '@service/auth.service'
import { checkPasswd } from '@service/passwd.service'
import { createUser } from '@service/user.service'
import emailTemplates from '@template/mailTemplates'
import { generateHex, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { isEmailCanSend, sendEmail } from '@util/mailer.util'
import { omit } from 'lodash'

//==========================================================================================
// Auth Service Processors
//==========================================================================================

export const processUserRegister = async (userData: UserRegistrationData, OTP: string | null = null) => {
    logger.debug('service/auth', 'Processing user registration', {
        ...userData,
        password: 'qwqawa',
        OTP: OTP ? 'provided' : 'not provided'
    })

    const checkPasswdResult = await checkPasswd(userData.password)
    if (!checkPasswdResult.status)
        return structuredReturn(false, checkPasswdResult.code || 500, checkPasswdResult.message || 'Invalid password')

    try {
        if (!OTP) {
            logger.debug('service/auth', 'Starting generate OTP')

            const sendCheck = await isEmailCanSend(userData.email)
            if (!sendCheck.status)
                return structuredReturn(false, sendCheck.code || 500, sendCheck.message || 'Internal error')

            const { status: newOTPStatus, data: newOTP } = await generateHex(4)

            if (!newOTPStatus || !newOTP) return structuredReturn(false, 500, 'Failed to generate OTP')

            cache.insertCache(`auth:otp:${userData.email}`, newOTP, 60 * 10)
            const sendResult = await sendEmail(
                userData.email,
                '[MIAOMC] 验证你的操作',
                emailTemplates.verificationEmail({
                    username: userData.username,
                    action: '注册新账户',
                    OTP: newOTP,
                    expireMinute: 10
                }),
                true
            )

            if (!sendResult.status)
                return structuredReturn(false, sendResult.code || 500, sendResult.message || 'Internal error')

            return structuredReturn(true, 200, 'Send code successfully')
        }
        const cachedOTP = await cache.readCache(`auth:otp:${userData.email}`)
        if (!cachedOTP) return structuredReturn(false, 400, 'OTP is invalid or has expired, please request a new one')

        if (cachedOTP !== OTP) return structuredReturn(false, 400, 'OTP is incorrect')

        cache.removeCache(`auth:otp:${userData.email}`)

        const registerResult = await createUser(userData)
        if (!registerResult.status)
            return structuredReturn(false, registerResult.code || 500, registerResult.message || 'Internal error')

        const sendWelcome = await sendEmail(
            userData.email,
            `[MIAOMC] 欢迎 ${userData.username} 加入MIAOMC！`,
            emailTemplates.welcomeEmail({ username: userData.username }),
            true
        )
        if (!sendWelcome.status) logger.warn('service/auth', 'Failed to send welcome email', sendWelcome)

        const regResult = omit(registerResult.data, ['password']) as Omit<typeof registerResult.data, 'password'>

        return structuredReturn(true, 200, 'User registered successfully', regResult)
    } catch (err) {
        logger.error('service/auth', 'Error processing user registration', err)
        return structuredReturn(false, 500, 'Error processing user registration')
    }
}

export const processUserLogin = async (identifier: 'email' | 'username', value: string, passwd: string) => {
    logger.debug('service/auth', `Processing user login for ${identifier}`, { value })

    try {
        const verifyResult = await verifyPasswd(identifier, value, passwd)
        if (!verifyResult.status)
            return structuredReturn(false, verifyResult.code || 500, verifyResult.message || 'Internal error')

        const IntrospectTokenData = await processIntrospectTokenGeneration(identifier, value)
        if (!IntrospectTokenData.status || !IntrospectTokenData.data)
            return structuredReturn(
                false,
                IntrospectTokenData.code || 500,
                IntrospectTokenData.message || 'Error generating introspect token'
            )

        return structuredReturn(true, 200, 'Login successfully', IntrospectTokenData.data)
    } catch (err) {
        logger.error('service/auth', 'Error processing user login', err)
        return structuredReturn(false, 500, 'Error processing user login')
    }
}
