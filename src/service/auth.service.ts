import { cache } from '@repo/cache.repo'
import { isUserRegistrable, updateUser } from '@repo/user.repo'
import { processIntrospectTokenGeneration } from '@service/introspect.service'
import { checkPasswd, hashPasswd } from '@service/passwd.service'
import { createUser, findUserPasswd, UserRegistrationData } from '@service/user.service'
import { generateHex, isEmail, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { isEmailCanSend, sendEmail } from '@util/mailer.util'
import bcrypt from 'bcrypt'
import emailTemplates from 'src/templates/mailTemplates'

export const verifyPasswd = async (identifier: 'email' | 'username', value: string, passwd: string) => {
    logger.debug('service/passwd', `verifying passwd for ${identifier}`, `${passwd.slice(0, 3)}*****`)

    try {
        const usrPasswd = await findUserPasswd(identifier, value)

        if (!usrPasswd.status)
            return structuredReturn(false, 500, usrPasswd.message || 'Error to verify user  password')

        if (!usrPasswd.data || !usrPasswd.data)
            return structuredReturn(false, usrPasswd.code, 'Unable to find user passwd')

        const compareResult = await bcrypt.compare(passwd, usrPasswd.data)
        if (!compareResult) {
            return structuredReturn(false, 401, 'Invalid password')
        }
        return structuredReturn(true, 200, 'Password is valid', { compare: compareResult })
    } catch (err) {
        logger.error('service/passwd', 'Unable to verify user passwd', err)
        return structuredReturn(false, 500, 'Error to verify user password')
    }
}

export const updateUserPasswd = async (identifier: 'email' | 'username' | 'id', value: string, newPasswd: string) => {
    logger.debug('service/passwd', 'Updating user password', { identifier, value })

    if (identifier === 'email' && !isEmail(value).status) return structuredReturn(false, 400, 'Invalid email format')

    const checkPasswdResult = await checkPasswd(newPasswd)
    if (!checkPasswdResult.status)
        return structuredReturn(false, checkPasswdResult.code || 500, checkPasswdResult.message || 'Invalid password')

    try {
        const userExistResult = await isUserRegistrable(identifier, value)
        if (!userExistResult.status)
            return structuredReturn(false, userExistResult.code || 500, userExistResult.message || 'Internal error')

        const hashedPasswd = await hashPasswd(newPasswd)
        if (!hashedPasswd.status || !hashedPasswd.data)
            return structuredReturn(false, hashedPasswd.code || 500, hashedPasswd.message || 'Internal error')

        const updateResult = await updateUser(identifier, value, { password: hashedPasswd.data })
        if (!updateResult.status)
            return structuredReturn(false, updateResult.code || 500, updateResult.message || 'Internal Error')

        return structuredReturn(true, 200, 'Password updated successfully')
    } catch (err) {
        logger.error('service/passwd', 'Unable to update user password', err)
        return structuredReturn(false, 500, 'Error to update user password')
    }
}

//==========================================================================================
// Auth Service Processors
//==========================================================================================

export const processUserRegister = async (userData: UserRegistrationData, OTP: string | null = null) => {
    logger.debug('service/auth', 'Processing user registration', { userData, OTP: OTP ? 'provided' : 'not provided' })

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

        return structuredReturn(true, 200, 'User registered successfully', registerResult.data)
    } catch (err) {
        logger.error('service/auth', 'Error processing user registration', err)
        return structuredReturn(false, 500, 'Error processing user registration')
    }
}

export const processUserLogin = async (identifier: 'email' | 'username', value: string, passwd: string) => {
    logger.debug('service/auth', `Processing user login for ${identifier}`, { value })

    const passwdCheck = await checkPasswd(passwd)
    if (!passwdCheck.status)
        return structuredReturn(false, passwdCheck.code || 500, passwdCheck.message || 'Invalid password')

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
