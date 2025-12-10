import { insertUser } from '@repo/user.repo'
import { structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'
import { checkPasswd, hashPasswd } from './passwd.service'

export interface UserRegistrationData {
    username: string
    email: string
    password: string
}

export const createUser = async (userData: UserRegistrationData) => {
    logger.debug('service/user', 'Starting register user', userData)
    try {
        const { email, username, password } = userData

        const passwdCheck = await checkPasswd(password)
        if (!passwdCheck.status) return structuredReturn(false, passwdCheck.code, passwdCheck.message)

        const hashedPasswd = await hashPasswd(password)
        if (!hashedPasswd.status || !hashedPasswd.data?.password)
            return structuredReturn(false, hashedPasswd.code, hashedPasswd.message)

        const result = await insertUser(email, username, hashedPasswd.data.password)

        if (!result.status || !result.data) return structuredReturn(false, result.code, result.message)

        return structuredReturn(true, 200, 'User register successfully', result.data)
    } catch (err) {
        logger.error('service/user', 'Error register user', err)
        return structuredReturn(false, 500, 'Error register user')
    }
}
