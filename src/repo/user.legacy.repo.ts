import { Prisma } from '@generated/prisma/browser'
import { db } from '@repo/index.repo'
import { generateUsername } from '@service/user.legacy.service'
import { isEmail, structuredReturn } from '@util/common.util'
import { logger } from '@util/logger.util'

export const isUserExist = async (identifier: 'username' | 'email' | 'id', value: string | number) => {
    logger.debug('repo/user', 'Checking if user exists', { identifier, value })

    if (identifier === 'email' && !isEmail(value as string).status)
        return structuredReturn(false, 400, 'Invalid email format')

    try {
        const whereField = { [identifier]: value } as unknown as Prisma.UserWhereUniqueInput
        const user = await db.user.findUnique({
            where: {
                ...whereField
            }
        })

        if (!user) {
            return structuredReturn(false, 404, 'User does not exist')
        }

        const { password: _password, ...userWithoutPasswd } = user

        return structuredReturn(true, 200, 'User exists', userWithoutPasswd)
    } catch (err) {
        logger.error('repo/user', 'Error to find user', err)
        return structuredReturn(false, 500, 'Error to find user')
    }
}

export const isUserRegistrable = async (email: string, username: string) => {
    logger.debug('repo/user', 'Checking if user exists', { email, username })

    try {
        const user = await db.user.findMany({
            where: {
                OR: [{ email }, { username }]
            }
        })

        if (user.length > 0) {
            return structuredReturn(false, 409, 'Email or Username already exists', user)
        }

        return structuredReturn(true, 200, 'User can be registered')
    } catch (err) {
        logger.error('repo/user', 'Error inserting user', err)
        return structuredReturn(false, 500, 'Error inserting user')
    }
}

export const insertUser = async (email: string, username: string | undefined, password: string) => {
    logger.debug('repo/user', 'Inserting user', { email, username })

    if (!email || !password) return structuredReturn(false, 400, 'Invalid arguments')

    try {
        // 该逻辑可能理论上永远无法触达，但因为安全问题，保留冗余
        if (!username) {
            const generateResult = await generateUsername()
            if (!generateResult.status || !generateResult.data)
                return structuredReturn(false, generateResult.code || 500, generateResult.message || 'Internal error')

            username = generateResult.data
        }

        const checkResult = await isUserRegistrable(email, username)
        if (!checkResult.status) return structuredReturn(false, checkResult.code, checkResult.message)

        const user = await db.user.create({
            data: {
                email,
                username,
                password,
                displayName: username
            }
        })

        if (!user) {
            return structuredReturn(false, 500, 'User insertion failed')
        }

        return structuredReturn(true, 201, 'User inserted successfully', { ...user, password: undefined })
    } catch (err) {
        if ((err as { code?: string })?.code === 'P2002') {
            logger.warn('repo/user', 'Race condition detected: User already exists', err)
            return structuredReturn(false, 409, 'Email or Username already exists')
        }
        logger.error('repo/user', 'Error inserting user', err)
        return structuredReturn(false, 500, 'Error inserting user')
    }
}

export const readUser = async (identifier: 'username' | 'email' | 'id', value: string | number) => {
    logger.debug('repo/user', 'Reading user', { identifier, value })

    if (identifier === 'email' && !isEmail(value as string).status)
        return structuredReturn(false, 400, 'Invalid email format')

    const whereField = { [identifier]: value } as unknown as Prisma.UserWhereUniqueInput
    try {
        const user = await db.user.findFirst({
            where: {
                ...whereField,
                deletedAt: null
            }
        })
        if (!user) return structuredReturn(false, 404, 'User not found')

        return structuredReturn(true, 200, 'User found successfully', user)
    } catch (err) {
        logger.error('repo/user', 'Error reading user', err)
        return structuredReturn(false, 500, 'Error reading user')
    }
}

export const readUserWithProfiles = async (userId: string, sessionProfileUUID?: string) => {
    logger.debug('repo/user', 'Reading user with primary and session profile', { userId, sessionProfileUUID })

    try {
        const playersWhere = sessionProfileUUID
            ? {
                  deletedAt: null,
                  OR: [{ isPrimary: true }, { uuid: sessionProfileUUID }]
              }
            : {
                  deletedAt: null,
                  isPrimary: true
              }

        const user = await db.user.findFirst({
            where: {
                id: userId,
                deletedAt: null
            },
            include: {
                players: {
                    where: playersWhere
                }
            }
        })

        if (!user) return structuredReturn(false, 404, 'User not found')

        return structuredReturn(true, 200, 'User with profiles found successfully', user)
    } catch (err) {
        logger.error('repo/user', 'Error reading user with profiles', err)
        return structuredReturn(false, 500, 'Error reading user with profiles')
    }
}

export const readUserList = async (offset = 0, limit = 10) => {
    logger.debug('repo/user', 'Reading user list', { offset, limit })

    try {
        const users = await db.user.findMany({
            skip: offset,
            take: limit
        })

        const usersWithoutPasswd = users.map(({ password: _password, ...user }) => user)

        return structuredReturn(true, 200, 'User list retrieved successfully', usersWithoutPasswd)
    } catch (error) {
        logger.error('repo/user', 'Error reading user list', error)
        return structuredReturn(false, 500, 'Error reading user list')
    }
}

export const updateUser = async (
    identifier: 'username' | 'email' | 'id',
    value: string | number,
    data: Partial<Prisma.UserUpdateInput>
) => {
    logger.debug('repo/user', 'Updating user', { identifier, value, data })

    if (identifier === 'email' && !isEmail(value as string).status)
        return structuredReturn(false, 400, 'Invalid email format')

    if (!data || Object.keys(data).length === 0) return structuredReturn(false, 400, 'No data provided for update')

    const whereField = { [identifier]: value } as unknown as Prisma.UserWhereUniqueInput

    try {
        await db.user.update({
            where: {
                ...whereField
            },
            data: {
                ...data
            }
        })
        return structuredReturn(true, 200, 'User updated successfully')
    } catch (err) {
        logger.error('repo/user', 'Error updating user', err)
        return structuredReturn(false, 500, 'Error updating user')
    }
}

// Todo: Implement user deletion

// export const deleteUser = async (identifier: 'username' | 'email' | 'id', value: string | number) => {
//     logger.debug('repo/user', 'Deleting user', { identifier, value })

//     if (identifier === 'email' && !isEmail(value as string).status)
//         return structuredReturn(false, 'Invalid email format')

//     const whereField = { [identifier]: value } as unknown as Prisma.UserWhereUniqueInput

//     try {
//         const user = await db.user.delete({
//             where: {
//                 ...whereField
//             }
//         })

//         if (!user) return structuredReturn(false, 'User not found')

//         return structuredReturn(true, 'User deleted successfully', user as object)
//     } catch (err) {
//         logger.error('repo/user', 'Error deleting user', err)
//         return structuredReturn(false, 'Error deleting user')
//     }
// }

// export const deleteUserSoft = async (identifier: 'username' | 'email' | 'id', value: string | number) => {
//     logger.debug('repo/user', 'Soft deleting user', { identifier, value })

//     if (identifier === 'email' && !isEmail(value as string).status)
//         return structuredReturn(false, 'Invalid email format')

//     try {
//         const currentTimeStamp = new Date()
//         const result = await updateUser(identifier, value, {
//             username: `DEL_${currentTimeStamp.getTime()}`,
//             email: `DEL_${currentTimeStamp.getTime()}@deleted.miaomc.account`,
//             deletedAt: currentTimeStamp
//         })

//         if (!result) return structuredReturn(false, 'User not found')

//         return structuredReturn(true, 'User soft deleted successfully', result as object)
//     } catch (err) {
//         logger.error('repo/user', 'Error soft deleting user', err)
//         return structuredReturn(false, 'Error soft deleting user')
//     }
// }
