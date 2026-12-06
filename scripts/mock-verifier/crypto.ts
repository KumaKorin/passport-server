import 'dotenv/config'

import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

export const VERIFIER_ACTIONS = ['login', 'reset_password', 'bind_player', 'conflict'] as const
export type VerifierAction = (typeof VERIFIER_ACTIONS)[number]

export const PLAYER_ROLES = ['owner', 'staff', 'moderator', 'member'] as const
export type PlayerRoleName = (typeof PLAYER_ROLES)[number]

export interface VerifierEnv {
    projectRoot: string
    privateKeyPath: string
    verifierSalt: string
    passportUrl: string
    frontendUrl: string
    infoEndpoint: string
    infoApiKey: string
    infoApiSecret: string
    infoApiSalt: string
}

export interface VerifierPayload {
    token_uuid: string
    player_name: string
    player_uuid: string
    action: VerifierAction | string
    expire_at: number
    [key: string]: unknown
}

export interface GenerateVerifierLinkOptions {
    playerName?: string
    playerUuid?: string
    action?: VerifierAction | string
    ttlSec?: number
    tokenUuid?: string
    verifierToken?: string
    verifierSalt?: string
    publicKey?: crypto.KeyObject
    keyPath?: string
    passportUrl?: string
    frontendUrl?: string
    expired?: boolean
    badHash?: boolean
    extraFields?: Record<string, unknown>
}

export interface GeneratedVerifierLink {
    payload: VerifierPayload
    plainBase64: string
    verifierToken: string
    hash: string
    data: string
    query: string
    apiUrl: string
    frontendUrl: string
}

export interface VerifyInfoClientAuthParams {
    method: string
    path: string
    rawBody: string
    headers: Record<string, string | string[] | undefined>
    apiKey?: string
    apiSecret?: string
    apiSalt?: string
    strictExpire?: boolean
}

export interface VerifyInfoClientAuthResult {
    ok: boolean
    warnings: string[]
    reason?: string
}

export interface SendVerifierResponse {
    status: number
    statusText: string
    setCookies: string[]
    headers: Record<string, string>
    bodyText: string
    bodyJson: unknown | null
}

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const defaultProjectRoot = path.resolve(currentDir, '../..')

const firstHttpOrigin = (rawOrigins: string | undefined): string => {
    if (!rawOrigins) return ''
    const parts = rawOrigins
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    const matched = parts.find((item) => /^https?:\/\//i.test(item) && !item.includes('*'))
    return matched ? matched.replace(/\/+$/, '') : ''
}

export const loadVerifierEnv = (): VerifierEnv => {
    const port = process.env.APP_PORT || '3000'
    const corsOrigin = firstHttpOrigin(process.env.APP_CORS_ORIGIN)

    return {
        projectRoot: defaultProjectRoot,
        privateKeyPath: path.join(defaultProjectRoot, 'keys/private.key'),
        verifierSalt: process.env.APP_VERIFIER_SALT || '',
        passportUrl: `http://localhost:${port}`,
        frontendUrl: corsOrigin ? `${corsOrigin}/verifier` : '',
        infoEndpoint: process.env.APP_INFO_ENDPOINT || '',
        infoApiKey: process.env.APP_INFO_API_KEY || '',
        infoApiSecret: process.env.APP_INFO_API_SECRET || '',
        infoApiSalt: process.env.APP_INFO_API_SALT || ''
    }
}

export const loadPublicKey = (keyPath?: string): crypto.KeyObject => {
    const env = loadVerifierEnv()
    const resolvedPath = keyPath ? path.resolve(keyPath) : env.privateKeyPath

    if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Key file not found at: ${resolvedPath}`)
    }

    const pem = fs.readFileSync(resolvedPath, 'utf-8').trim()
    if (!pem) {
        throw new Error(`Key file is empty: ${resolvedPath}`)
    }

    return crypto.createPublicKey(pem)
}

const appendQueryToUrl = (baseUrl: string, data: string, hash: string): string => {
    if (!baseUrl) return ''
    const trimmed = baseUrl.trim()
    if (!trimmed) return ''

    try {
        const parsed = new URL(trimmed)
        parsed.searchParams.set('data', data)
        parsed.searchParams.set('hash', hash)
        return parsed.toString()
    } catch {
        const sep = trimmed.includes('?') ? '&' : '?'
        return `${trimmed}${sep}${new URLSearchParams({ data, hash }).toString()}`
    }
}

const flipFirstHexChar = (hex: string): string => {
    const first = hex[0]?.toLowerCase() === 'a' ? 'b' : 'a'
    return `${first}${hex.slice(1)}`
}

export const generateVerifierLink = (options: GenerateVerifierLinkOptions = {}): GeneratedVerifierLink => {
    const env = loadVerifierEnv()
    const verifierSalt = options.verifierSalt ?? env.verifierSalt

    if (!verifierSalt) {
        throw new Error('APP_VERIFIER_SALT is empty. Set it in .env or pass --salt <value>.')
    }

    const publicKey = options.publicKey ?? loadPublicKey(options.keyPath)
    const nowSec = Math.floor(Date.now() / 1000)
    const ttlSec = options.ttlSec ?? 600
    const expireAt = options.expired ? nowSec - 60 : nowSec + ttlSec

    const payload: VerifierPayload = {
        ...(options.extraFields ?? {}),
        token_uuid: options.tokenUuid || crypto.randomUUID(),
        player_name: options.playerName || 'DebugPlayer',
        player_uuid: options.playerUuid || crypto.randomUUID(),
        action: options.action || 'login',
        expire_at: expireAt
    }

    const plainBase64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64')
    const verifierToken = options.verifierToken || crypto.randomBytes(32).toString('hex')

    const aesKey = crypto.randomBytes(32)
    const iv = crypto.randomBytes(12)
    const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv)
    const encryptedBuf = Buffer.concat([cipher.update(Buffer.from(plainBase64, 'utf-8')), cipher.final()])
    const authTag = cipher.getAuthTag()

    const encryptedKey = crypto
        .publicEncrypt(
            {
                key: publicKey,
                padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
                oaepHash: 'sha256',
                oaepLabel: Buffer.alloc(0)
            },
            aesKey
        )
        .toString('base64')

    const envelope = {
        encryptedKey,
        iv: iv.toString('base64'),
        algorithmVersion: 1,
        encryptedData: encryptedBuf.toString('base64'),
        authTag: authTag.toString('base64')
    }

    const data = Buffer.from(JSON.stringify(envelope), 'utf-8').toString('base64')

    let hash = crypto
        .createHash('sha256')
        .update(plainBase64 + verifierToken + verifierSalt)
        .digest('hex')

    if (options.badHash) {
        hash = flipFirstHexChar(hash)
    }

    const query = new URLSearchParams({ data, hash }).toString()
    const passportBase = (options.passportUrl ?? env.passportUrl).replace(/\/+$/, '')
    const apiUrl = `${passportBase}/api/v1/verifier?${query}`
    const frontendBase = options.frontendUrl !== undefined ? options.frontendUrl : env.frontendUrl
    const frontendUrl = appendQueryToUrl(frontendBase, data, hash)

    return {
        payload,
        plainBase64,
        verifierToken,
        hash,
        data,
        query,
        apiUrl,
        frontendUrl
    }
}

const getHeaderValue = (headers: Record<string, string | string[] | undefined>, name: string): string => {
    const target = name.toLowerCase()
    for (const [key, value] of Object.entries(headers)) {
        if (key.toLowerCase() !== target) continue
        if (Array.isArray(value)) return value[0] ?? ''
        return value ?? ''
    }
    return ''
}

export const verifyInfoClientAuth = (params: VerifyInfoClientAuthParams): VerifyInfoClientAuthResult => {
    const env = loadVerifierEnv()
    const apiKey = params.apiKey ?? env.infoApiKey
    const apiSecret = params.apiSecret ?? env.infoApiSecret
    const apiSalt = params.apiSalt ?? env.infoApiSalt
    const warnings: string[] = []

    if (!apiKey || !apiSecret) {
        return {
            ok: false,
            warnings,
            reason: 'APP_INFO_API_KEY or APP_INFO_API_SECRET is not configured'
        }
    }

    const providedKey = getHeaderValue(params.headers, 'x-miaomc-info-key')
    const providedToken = getHeaderValue(params.headers, 'x-miaomc-info-token')
    const timestamp = getHeaderValue(params.headers, 'x-miaomc-info-timestamp')
    const expireAt = getHeaderValue(params.headers, 'x-miaomc-info-expire')
    const nonce = getHeaderValue(params.headers, 'x-miaomc-info-nonce')

    if (!providedKey || !providedToken || !timestamp || !expireAt || !nonce) {
        return {
            ok: false,
            warnings,
            reason: 'Missing x-miaomc-info-* authentication headers'
        }
    }

    if (providedKey !== apiKey) {
        return {
            ok: false,
            warnings,
            reason: 'x-miaomc-info-key mismatch'
        }
    }

    const expireNum = Number(expireAt)
    if (Number.isNaN(expireNum)) {
        return {
            ok: false,
            warnings,
            reason: 'Invalid x-miaomc-info-expire header'
        }
    }

    if (Date.now() > expireNum) {
        const msg = `x-miaomc-info-expire (${expireNum}) already elapsed (infoclient uses +300ms window)`
        if (params.strictExpire) {
            return { ok: false, warnings, reason: msg }
        }
        warnings.push(msg)
    }

    if (!/^[0-9a-f]{64}$/i.test(providedToken)) {
        return {
            ok: false,
            warnings,
            reason: 'x-miaomc-info-token is not a 64-char hex digest'
        }
    }

    const method = params.method.toUpperCase()
    const candidates = [params.rawBody || 'null']
    // axios GET requests pass JSON.stringify({}) to generateAuthHeaders while HTTP transport may strip GET body
    if (method === 'GET' && !params.rawBody) {
        candidates.push('{}')
    }

    const providedBuf = Buffer.from(providedToken.toLowerCase(), 'hex')
    const matched = candidates.some((candidatePayload) => {
        const payloadToBase64 = Buffer.from(candidatePayload).toString('base64')
        const signingString = `${method}:${params.path}//${payloadToBase64}@${timestamp}\n${nonce}\n${expireAt}\n${apiSalt}`
        const expectedHex = crypto.createHmac('sha256', apiSecret).update(signingString).digest('hex')
        const expectedBuf = Buffer.from(expectedHex, 'hex')
        return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf)
    })

    if (!matched) {
        return {
            ok: false,
            warnings,
            reason: 'x-miaomc-info-token HMAC mismatch'
        }
    }

    return { ok: true, warnings }
}

export const sendVerifierRequest = async (apiUrl: string): Promise<SendVerifierResponse> => {
    const response = await fetch(apiUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
            accept: 'application/json'
        }
    })

    const headersRecord: Record<string, string> = {}
    response.headers.forEach((value, key) => {
        headersRecord[key] = value
    })

    const headersWithGetSetCookie = response.headers as unknown as {
        getSetCookie?: () => string[]
    }
    const setCookies =
        typeof headersWithGetSetCookie.getSetCookie === 'function'
            ? headersWithGetSetCookie.getSetCookie()
            : headersRecord['set-cookie']
              ? [headersRecord['set-cookie']]
              : []

    const bodyText = await response.text()
    let bodyJson: unknown | null = null
    try {
        bodyJson = JSON.parse(bodyText)
    } catch {
        bodyJson = null
    }

    return {
        status: response.status,
        statusText: response.statusText,
        setCookies,
        headers: headersRecord,
        bodyText,
        bodyJson
    }
}
