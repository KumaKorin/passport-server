import { logger } from './logger.util'

export const isJSON = <T>(str: string): { status: boolean; data?: T } => {
    try {
        const data = JSON.parse(str)
        return { status: true, data }
    } catch (e) {
        logger.debug('util/common', `isJSON check failed for string: ${str}`, e)
        return { status: false }
    }
}

export const isBase64 = (str: string): { status: boolean; data?: string } => {
    try {
        const data = Buffer.from(str, 'base64').toString('utf-8')
        return { status: true, data }
    } catch (e) {
        logger.debug('util/common', `isBase64 check failed for string: ${str}`, e)
        return { status: false }
    }
}

export const isEmail = (str: string): { status: boolean } => {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    return { status: emailRegex.test(str) }
}

export const isPhoneNumber = (str: string): { status: boolean } => {
    const phoneRegex = /^[0-9]{10}$/
    return { status: phoneRegex.test(str) }
}

export const structuredReturn = (status: boolean, message: string, data?: string | object) => {
    return { status, message, data }
}
