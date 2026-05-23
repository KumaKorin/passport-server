import { db } from '@repo/index.repo'
import { structuredReturn } from '@util/common.util'
import { repoErrorHandler } from '@util/errorHandler'
import { appConfig } from '@util/getConfig.util'
import { logger } from '@util/logger.util'

const EMAIL_MASK_DOMAIN = appConfig('MAILMASK_DOMAIN', 'string', 'passport.miaomc.com')

export const withMaskedEmail = <T extends { mailMask?: string | null }>(data: T) => ({
    ...data,
    maskedEmail: data.mailMask ? `${data.mailMask}@${EMAIL_MASK_DOMAIN}` : undefined
})

export const insertPairwise = async (profileId: string, appId: string, mailMask?: string) => {
    logger.debug('repo/pairwise', 'Inserting pairwise', { profileId, appId, mailMask })
    try {
        const insertResult = await db.pairwise.create({
            data: {
                profile: { connect: { id: profileId } },
                app: { connect: { id: appId } },
                mailMask: mailMask ?? null
            }
        })

        return structuredReturn(true, 200, 'Pairwise inserted successfully', insertResult)
    } catch (error) {
        return repoErrorHandler(error, 'repo/pairwise', 'Error inserting pairwise')
    }
}

export const readPairwiseByProfile = async (profileId: string, appId: string) => {
    logger.debug('repo/pairwise', 'Reading pairwise by profile', { profileId, appId })
    try {
        const pairwise = await db.pairwise.findFirst({
            where: {
                profileId,
                appId,
                deletedAt: null
            }
        })

        if (!pairwise) return structuredReturn(true, 404, 'Pairwise not found for the given profile and app')

        return structuredReturn(true, 200, 'Pairwise found', withMaskedEmail(pairwise))
    } catch (error) {
        return repoErrorHandler(error, 'repo/pairwise', 'Error reading pairwise by profile')
    }
}

export const deletePairwise = async (pairwiseId: string) => {
    logger.debug('repo/pairwise', 'Deleting pairwise', { pairwiseId })
    try {
        const deleteResult = await db.pairwise.update({
            where: {
                id: pairwiseId,
                deletedAt: null
            },
            data: {
                deletedAt: new Date()
            }
        })

        return structuredReturn(true, 200, 'Pairwise deleted successfully', withMaskedEmail(deleteResult))
    } catch (error) {
        return repoErrorHandler(error, 'repo/pairwise', 'Error deleting pairwise')
    }
}

export const readMailMaskedPairwise = async (mailMask: string) => {
    logger.debug('repo/pairwise', 'Reading pairwise by mail mask', { mailMask })
    try {
        // 兼容传入完整邮箱（hex@domain）或纯 hex 的情况
        const normalizedMask = mailMask.includes('@') ? mailMask.split('@')[0] : mailMask

        const pairwise = await db.pairwise.findUnique({
            where: {
                mailMask: normalizedMask,
                deletedAt: null
            }
        })

        if (!pairwise) return structuredReturn(true, 404, 'Pairwise not found for the given mail mask')

        return structuredReturn(true, 200, 'Pairwise found', withMaskedEmail(pairwise))
    } catch (error) {
        return repoErrorHandler(error, 'repo/pairwise', 'Error reading pairwise by mail mask')
    }
}

export const batchDeletePairwiseByProfile = async (profileIds: string[]) => {
    logger.debug('repo/pairwise', 'Batch deleting pairwise by profileIds', { profileIds })
    try {
        const deleteResult = await db.pairwise.updateMany({
            where: {
                profileId: { in: profileIds },
                deletedAt: null
            },
            data: {
                deletedAt: new Date()
            }
        })

        return structuredReturn(true, 200, 'Pairwise batch deleted successfully', deleteResult)
    } catch (error) {
        return repoErrorHandler(error, 'repo/pairwise', 'Error batch deleting pairwise by profileIds')
    }
}
