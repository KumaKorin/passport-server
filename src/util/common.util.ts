import { logger } from '@util/logger.util'
import crypto from 'crypto'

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
        logger.debug('util/common', `isBase64 check failed for string: ${str.slice(0, 16)}....`, e)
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

export const structuredReturn = <T = null>(status: boolean, code: number, message: string, data: T | null = null) => {
    return { status, code, message, data }
}

export const generateHex = async (length: number = 32) => {
    try {
        const token = await crypto.randomBytes(length).toString('hex')
        return { status: true, data: token }
    } catch (error) {
        logger.error('util/token', 'Error generating token:', error)
        return { status: false }
    }
}

type CurrentTimestampFn = {
    (type: 'seconds' | 'milliseconds', format: 'ISOString'): string
    (type?: 'seconds' | 'milliseconds', format?: 'number'): number
}

export const currentTimestamp: CurrentTimestampFn = (
    type: 'seconds' | 'milliseconds' = 'seconds',
    format: 'number' | 'ISOString' = 'number'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
): any => {
    const now = Date.now()
    const value = type === 'seconds' ? Math.floor(now / 1000) : now

    if (format === 'ISOString') {
        const date = new Date(type === 'seconds' ? value * 1000 : value)
        return date.toISOString()
    }
    return value
}

export const structuredResponse = <T>(
    status: boolean,
    code: 200 | 300 | 400 | 500,
    msg: string,
    data: T | null = null
) => {
    return { status, code, message: msg, data }
}

export const formatPlayerUUID = (hex: string): string => {
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export const waitMS = (ms: number) => {
    return new Promise((resolve) => setTimeout(resolve, ms))
}
