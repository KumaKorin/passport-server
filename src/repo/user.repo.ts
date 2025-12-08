import { isEmail, structuredReturn } from '@util/common.util'
import { db } from '@repo/index.repo'
import { logger } from '@util/logger.util'
import { Prisma } from 'generated/prisma/browser'

export const insertUser = async (email: string, username: string, password: string) => {
    try {
        const user = await db.user.create({
            data: {
                email,
                username,
                password,
                displayName: username
            }
        })

        if (!user) {
            return structuredReturn(false, 'User insertion failed')
        }

        return structuredReturn(true, 'User inserted successfully', { ...user, password: undefined })
    } catch (error) {
        logger.error('repo/user', 'Error inserting user', error)
        return structuredReturn(false, 'Error inserting user', error as string | object)
    }
}

export const readUser = async (identifier: 'username' | 'email' | 'id', value: string | number) => {
    logger.debug('repo/user', 'Reading user', { identifier, value })

    if (identifier === 'email' && !isEmail(value as string).status)
        return structuredReturn(false, 'Invalid email format')

    const whereField = { [identifier]: value } as unknown as Prisma.UserWhereUniqueInput
    try {
        const user = await db.user.findFirst({
            where: {
                ...whereField
            }
        })
        if (!user) return structuredReturn(false, 'User not found')

        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { password: _password, ...userWithoutPasswd } = user

        return structuredReturn(true, 'User found successfully', userWithoutPasswd as object)
    } catch (error) {
        logger.error('repo/user', 'Error reading user', error)
        return structuredReturn(false, 'Error reading user', error as string | object)
    }
}

export const readUserList = async (offset = 0, limit = 10) => {
    logger.debug('repo/user', 'Reading user list', { offset, limit })

    try {
        const users = await db.user.findMany({
            skip: offset,
            take: limit
        })

        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const usersWithoutPasswd = users.map(({ password: _password, ...user }) => user)

        return structuredReturn(true, 'User list retrieved successfully', usersWithoutPasswd)
    } catch (error) {
        logger.error('repo/user', 'Error reading user list', error)
        return structuredReturn(false, 'Error reading user list', error as string | object)
    }
}

export const readUserPasswd = async (identifier: 'username' | 'email' | 'id', value: string | number) => {
    logger.debug('repo/user', 'Reading userPassword', { identifier, value })

    if (identifier === 'email' && !isEmail(value as string).status)
        return structuredReturn(false, 'Invalid email format')

    const whereField = { [identifier]: value } as unknown as Prisma.UserWhereUniqueInput

    try {
        const user = await db.user.findUnique({
            where: {
                ...whereField
            },
            select: {
                password: true
            }
        })

        if (!user) return structuredReturn(false, 'User not found')

        return structuredReturn(true, 'User found successfully', user.password)
    } catch (error) {
        logger.error('repo/user', 'Error reading user', error)
        return structuredReturn(false, 'Error reading user', error as string | object)
    }
}

export const updateUser = async (
    identifier: 'username' | 'email' | 'id',
    value: string | number,
    data: Partial<Prisma.UserUpdateInput>
) => {
    logger.debug('repo/user', 'Updating user', { identifier, value, data })

    if (identifier === 'email' && !isEmail(value as string).status)
        return structuredReturn(false, 'Invalid email format')

    if (!data || Object.keys(data).length === 0) return structuredReturn(false, 'No data provided for update')

    // 阻止更新某些字段
    const keyShouldNotBeUpdated = ['id', 'createdAt', 'deletedAt']
    if (Object.keys(data).some((key) => keyShouldNotBeUpdated.includes(key)))
        return structuredReturn(false, 'Invalid key')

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
        return structuredReturn(true, 'User updated successfully')
    } catch (error) {
        logger.error('repo/user', 'Error updating user', error)
        return structuredReturn(false, 'Error updating user', error as string | object)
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
//     } catch (error) {
//         logger.error('repo/user', 'Error deleting user', error)
//         return structuredReturn(false, 'Error deleting user', error as string | object)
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
//     } catch (error) {
//         logger.error('repo/user', 'Error soft deleting user', error)
//         return structuredReturn(false, 'Error soft deleting user', error as string | object)
//     }
// }
