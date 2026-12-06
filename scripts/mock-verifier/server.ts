#!/usr/bin/env tsx

import http, { IncomingMessage, ServerResponse } from 'http'
import path from 'path'
import { fileURLToPath } from 'url'

import {
    generateVerifierLink,
    loadVerifierEnv,
    PLAYER_ROLES,
    PlayerRoleName,
    sendVerifierRequest,
    VERIFIER_ACTIONS,
    verifyInfoClientAuth
} from './crypto'
import { renderDebugUiHtml } from './ui'

export interface TokenRecord {
    token_uuid: string
    token: string
    playerName?: string
    playerUuid?: string
    action?: string
    oneTime: boolean
    usedCount: number
    createdAt: string
}

export interface CallbackLogEntry {
    id: number
    time: string
    method: string
    path: string
    status: number
    detail: string
}

export interface MockServerOptions {
    host?: string
    port?: number
    prefix?: string
    defaultRole?: PlayerRoleName
    oneTime?: boolean
    strictAuth?: boolean
    skipAuth?: boolean
    keyPath?: string
    quiet?: boolean
}

export interface StartedMockServer {
    server: http.Server
    host: string
    port: number
    prefix: string
    url: string
    endpointUrl: string
    close: () => Promise<void>
}

const isLocalHost = (hostname: string): boolean => {
    const normalized = hostname.toLowerCase()
    return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '0.0.0.0' || normalized === '::1'
}

const normalizePrefix = (rawPrefix: string): string => {
    const trimmed = rawPrefix.trim()
    if (!trimmed || trimmed === '/') return ''
    const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
    return withLeading.replace(/\/+$/, '')
}

export const inferDefaultsFromInfoEndpoint = (infoEndpoint: string): { port: number; prefix: string } => {
    if (!infoEndpoint) {
        return { port: 4100, prefix: '' }
    }

    try {
        const parsed = new URL(infoEndpoint)
        const port = isLocalHost(parsed.hostname)
            ? Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80))
            : 4100
        const prefix = normalizePrefix(parsed.pathname)
        return { port: Number.isNaN(port) ? 4100 : port, prefix }
    } catch {
        return { port: 4100, prefix: '' }
    }
}

const readRequestBody = (req: IncomingMessage): Promise<string> =>
    new Promise((resolve, reject) => {
        const chunks: Buffer[] = []
        req.on('data', (chunk: Buffer) => chunks.push(chunk))
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
        req.on('error', reject)
    })

const sendJson = (res: ServerResponse, statusCode: number, body: unknown): void => {
    const payload = JSON.stringify(body)
    res.writeHead(statusCode, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(payload)
    })
    res.end(payload)
}

const sendHtml = (res: ServerResponse, statusCode: number, html: string): void => {
    res.writeHead(statusCode, {
        'content-type': 'text/html; charset=utf-8',
        'content-length': Buffer.byteLength(html)
    })
    res.end(html)
}

const isPlayerRole = (value: unknown): value is PlayerRoleName =>
    typeof value === 'string' && (PLAYER_ROLES as readonly string[]).includes(value)

const parseJsonObject = (raw: string): Record<string, unknown> | null => {
    if (!raw.trim()) return {}
    try {
        const parsed: unknown = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>
        }
        return null
    } catch {
        return null
    }
}

export const startMockVerifierServer = async (options: MockServerOptions = {}): Promise<StartedMockServer> => {
    const env = loadVerifierEnv()
    const inferred = inferDefaultsFromInfoEndpoint(env.infoEndpoint)

    const host = options.host || '127.0.0.1'
    const port = options.port !== undefined ? options.port : inferred.port
    const prefix = normalizePrefix(options.prefix !== undefined ? options.prefix : inferred.prefix)
    const defaultRole: PlayerRoleName = options.defaultRole || 'member'
    const defaultOneTime = Boolean(options.oneTime)
    const strictAuth = Boolean(options.strictAuth)
    const skipAuth = Boolean(options.skipAuth)
    const keyPath = options.keyPath
    const quiet = Boolean(options.quiet)

    const tokens = new Map<string, TokenRecord>()
    const playerRoles = new Map<string, PlayerRoleName>()
    const logs: CallbackLogEntry[] = []
    let nextLogId = 1

    const pushLog = (method: string, reqPath: string, status: number, detail: string): void => {
        const entry: CallbackLogEntry = {
            id: nextLogId++,
            time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
            method,
            path: reqPath,
            status,
            detail
        }
        logs.unshift(entry)
        if (logs.length > 100) logs.pop()
        if (!quiet) {
            console.log(`[${entry.time}] ${method} ${reqPath} -> ${status} (${detail})`)
        }
    }

    const server = http.createServer(async (req, res) => {
        const method = (req.method || 'GET').toUpperCase()
        const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
        const pathname = parsedUrl.pathname

        try {
            // 1. Web Debug Console UI
            if (method === 'GET' && (pathname === '/' || pathname === '/_debug')) {
                const addressInfo = server.address()
                const actualPort = typeof addressInfo === 'object' && addressInfo ? addressInfo.port : port
                const infoEndpointDisplay = `http://${host}:${actualPort}${prefix}`
                const html = renderDebugUiHtml({
                    passportUrl: env.passportUrl,
                    frontendUrl: env.frontendUrl,
                    defaultRole,
                    infoEndpointDisplay
                })
                sendHtml(res, 200, html)
                return
            }

            const rawBody = await readRequestBody(req)

            // 2. Debug API: Generate link + auto-register token
            if (method === 'POST' && pathname === '/_debug/generate') {
                const body = parseJsonObject(rawBody)
                if (!body) {
                    sendJson(res, 400, { ok: false, message: 'Invalid JSON body' })
                    return
                }

                const actionInput = typeof body.action === 'string' ? body.action : 'login'
                if (!(VERIFIER_ACTIONS as readonly string[]).includes(actionInput)) {
                    sendJson(res, 400, { ok: false, message: `Invalid action: ${actionInput}` })
                    return
                }

                const roleInput = body.role
                const role: PlayerRoleName = isPlayerRole(roleInput) ? roleInput : defaultRole

                const generated = generateVerifierLink({
                    playerName: typeof body.playerName === 'string' ? body.playerName : undefined,
                    playerUuid: typeof body.playerUuid === 'string' ? body.playerUuid : undefined,
                    action: actionInput,
                    ttlSec: typeof body.ttlSec === 'number' ? body.ttlSec : undefined,
                    tokenUuid: typeof body.tokenUuid === 'string' ? body.tokenUuid : undefined,
                    verifierToken: typeof body.verifierToken === 'string' ? body.verifierToken : undefined,
                    passportUrl:
                        typeof body.passportUrl === 'string' && body.passportUrl ? body.passportUrl : undefined,
                    frontendUrl: typeof body.frontendUrl === 'string' ? body.frontendUrl : undefined,
                    expired: Boolean(body.expired),
                    badHash: Boolean(body.badHash),
                    keyPath
                })

                const oneTime = typeof body.oneTime === 'boolean' ? body.oneTime : defaultOneTime
                tokens.set(generated.payload.token_uuid, {
                    token_uuid: generated.payload.token_uuid,
                    token: generated.verifierToken,
                    playerName: generated.payload.player_name,
                    playerUuid: generated.payload.player_uuid,
                    action: generated.payload.action,
                    oneTime,
                    usedCount: 0,
                    createdAt: new Date().toISOString()
                })
                playerRoles.set(generated.payload.player_uuid, role)

                sendJson(res, 200, {
                    ok: true,
                    role,
                    oneTime,
                    ...generated
                })
                return
            }

            // 3. Debug API: Manage tokens
            if (method === 'GET' && pathname === '/_debug/tokens') {
                sendJson(res, 200, {
                    tokens: Array.from(tokens.values()).reverse()
                })
                return
            }

            if (method === 'POST' && pathname === '/_debug/tokens') {
                const body = parseJsonObject(rawBody)
                if (!body || typeof body.token_uuid !== 'string' || typeof body.token !== 'string') {
                    sendJson(res, 400, { ok: false, message: 'token_uuid and token are required' })
                    return
                }

                const record: TokenRecord = {
                    token_uuid: body.token_uuid,
                    token: body.token,
                    playerName: typeof body.player_name === 'string' ? body.player_name : undefined,
                    playerUuid: typeof body.player_uuid === 'string' ? body.player_uuid : undefined,
                    action: typeof body.action === 'string' ? body.action : undefined,
                    oneTime: typeof body.oneTime === 'boolean' ? body.oneTime : defaultOneTime,
                    usedCount: 0,
                    createdAt: new Date().toISOString()
                }
                tokens.set(record.token_uuid, record)
                sendJson(res, 200, { ok: true, record })
                return
            }

            if (method === 'DELETE' && pathname === '/_debug/tokens') {
                tokens.clear()
                sendJson(res, 200, { ok: true })
                return
            }

            // 4. Debug API: Manage player groups
            if (method === 'GET' && pathname === '/_debug/players') {
                sendJson(res, 200, {
                    defaultRole,
                    players: Array.from(playerRoles.entries()).map(([uuid, role]) => ({ uuid, role }))
                })
                return
            }

            const playerSetMatch = pathname.match(/^\/_debug\/players\/([^/]+)\/group$/)
            if (method === 'POST' && playerSetMatch) {
                const uuid = decodeURIComponent(playerSetMatch[1])
                const body = parseJsonObject(rawBody)
                if (!body || !isPlayerRole(body.role)) {
                    sendJson(res, 400, {
                        ok: false,
                        message: `role must be one of: ${PLAYER_ROLES.join(', ')}`
                    })
                    return
                }
                playerRoles.set(uuid, body.role)
                sendJson(res, 200, { ok: true, uuid, role: body.role })
                return
            }

            // 5. Debug API: Fake Verifier HTTP client proxy
            if (method === 'POST' && pathname === '/_debug/send') {
                const body = parseJsonObject(rawBody)
                if (!body || typeof body.apiUrl !== 'string' || !body.apiUrl.trim()) {
                    sendJson(res, 400, { ok: false, message: 'apiUrl is required' })
                    return
                }
                const result = await sendVerifierRequest(body.apiUrl.trim())
                sendJson(res, 200, result)
                return
            }

            // 6. Debug API: Callback logs
            if (method === 'GET' && pathname === '/_debug/logs') {
                sendJson(res, 200, { logs })
                return
            }

            // 7. Mock InfoClient Upstream Endpoints (strip optional prefix)
            let relativePath = pathname
            if (prefix) {
                if (!pathname.startsWith(prefix + '/') && pathname !== prefix) {
                    sendJson(res, 404, { status: false, code: 404, message: 'Not Found' })
                    return
                }
                relativePath = pathname.slice(prefix.length) || '/'
            }

            const tokenMatch = relativePath.match(/^\/token\/([^/]+)$/)
            if (method === 'POST' && tokenMatch) {
                if (!skipAuth) {
                    const auth = verifyInfoClientAuth({
                        method,
                        path: relativePath,
                        rawBody,
                        headers: req.headers,
                        strictExpire: strictAuth
                    })
                    if (!auth.ok) {
                        pushLog(method, pathname, 401, `Auth failed: ${auth.reason}`)
                        sendJson(res, 401, { status: false, code: 401, message: auth.reason || 'Unauthorized' })
                        return
                    }
                }

                const tokenUuid = decodeURIComponent(tokenMatch[1])
                const entry = tokens.get(tokenUuid)
                if (!entry) {
                    pushLog(method, pathname, 404, `Unknown token_uuid ${tokenUuid}`)
                    sendJson(res, 404, { status: false, code: 404, message: 'Verifier token not found' })
                    return
                }

                if (entry.oneTime && entry.usedCount > 0) {
                    pushLog(method, pathname, 410, `One-time token already consumed (${tokenUuid})`)
                    sendJson(res, 410, { status: false, code: 410, message: 'Verifier token already consumed' })
                    return
                }

                entry.usedCount += 1
                pushLog(
                    method,
                    pathname,
                    200,
                    `Returned token for ${entry.playerName || tokenUuid} (uses=${entry.usedCount})`
                )
                sendJson(res, 200, {
                    status: true,
                    code: 200,
                    message: 'ok',
                    data: { token: entry.token }
                })
                return
            }

            const groupMatch = relativePath.match(/^\/player\/([^/]+)\/group$/)
            if (method === 'GET' && groupMatch) {
                if (!skipAuth) {
                    const auth = verifyInfoClientAuth({
                        method,
                        path: relativePath,
                        rawBody,
                        headers: req.headers,
                        strictExpire: strictAuth
                    })
                    if (!auth.ok) {
                        pushLog(method, pathname, 401, `Auth failed: ${auth.reason}`)
                        sendJson(res, 401, { status: false, code: 401, message: auth.reason || 'Unauthorized' })
                        return
                    }
                }

                const playerUuid = decodeURIComponent(groupMatch[1])
                const role = playerRoles.get(playerUuid) ?? defaultRole
                pushLog(method, pathname, 200, `Returned group "${role}" for ${playerUuid}`)
                sendJson(res, 200, {
                    status: true,
                    code: 200,
                    message: 'ok',
                    data: role
                })
                return
            }

            sendJson(res, 404, { status: false, code: 404, message: 'Not Found' })
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            pushLog(method, pathname, 500, `Internal error: ${msg}`)
            sendJson(res, 500, { status: false, code: 500, message: msg })
        }
    })

    await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, host, () => {
            server.off('error', reject)
            resolve()
        })
    })

    const addressInfo = server.address()
    const boundPort = typeof addressInfo === 'object' && addressInfo ? addressInfo.port : port
    const url = `http://${host}:${boundPort}`
    const endpointUrl = `${url}${prefix}`

    const close = (): Promise<void> =>
        new Promise((resolve, reject) => {
            server.close((err) => {
                if (err) reject(err)
                else resolve()
            })
        })

    return { server, host, port: boundPort, prefix, url, endpointUrl, close }
}

const printHelp = (): void => {
    console.log(`
MIAOMC Mock Verifier & Info Server

用法:
  pnpm mock:verifier [options]

选项:
  --host <host>            监听主机 (默认: 127.0.0.1)
  --port <port>            监听端口 (默认: 从 APP_INFO_ENDPOINT 推断，否则 4100)
  --prefix <path>          Info API 路径前缀 (默认: 从 APP_INFO_ENDPOINT 推断，否则空)
  --default-role <role>    默认玩家组: owner | staff | moderator | member (默认: member)
  --one-time               将所有新生成的 token 默认设为一次性 (默认可重复使用)
  --strict-auth            严格校验 x-miaomc-info-expire 时间窗口 (注意 infoclient 默认仅 +300ms)
  --skip-auth              跳过 InfoClient HMAC / API Key 鉴权校验
  --key <path>             指定用于加密的 RSA 密钥文件路径 (默认: keys/private.key)
  -h, --help               显示帮助信息
`)
}

const parseCliArgs = (argv: string[]): MockServerOptions & { help?: boolean } => {
    const opts: MockServerOptions & { help?: boolean } = {}
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]
        const next = argv[i + 1]
        if (arg === '--help' || arg === '-h') {
            opts.help = true
        } else if (arg === '--host' && next) {
            opts.host = next
            i++
        } else if (arg === '--port' && next) {
            const p = Number(next)
            if (Number.isNaN(p) || p < 0) throw new Error(`Invalid --port: ${next}`)
            opts.port = p
            i++
        } else if (arg === '--prefix' && next !== undefined) {
            opts.prefix = next
            i++
        } else if (arg === '--default-role' && next) {
            if (!isPlayerRole(next)) {
                throw new Error(`Invalid --default-role "${next}". Must be one of: ${PLAYER_ROLES.join(', ')}`)
            }
            opts.defaultRole = next
            i++
        } else if (arg === '--one-time') {
            opts.oneTime = true
        } else if (arg === '--strict-auth') {
            opts.strictAuth = true
        } else if (arg === '--skip-auth') {
            opts.skipAuth = true
        } else if (arg === '--key' && next) {
            opts.keyPath = next
            i++
        } else {
            throw new Error(`Unknown or incomplete argument: ${arg}`)
        }
    }
    return opts
}

const isDirectExecution = (): boolean => {
    if (!process.argv[1]) return false
    return path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])
}

if (isDirectExecution()) {
    ;(async () => {
        try {
            const cliOpts = parseCliArgs(process.argv.slice(2))
            if (cliOpts.help) {
                printHelp()
                process.exit(0)
            }

            const env = loadVerifierEnv()
            const started = await startMockVerifierServer(cliOpts)
            const authMode = cliOpts.skipAuth ? 'skip' : cliOpts.strictAuth ? 'strict' : 'verify'

            const normalizedConfigured = env.infoEndpoint.replace(/\/+$/, '')
            const normalizedListening = started.endpointUrl.replace(/\/+$/, '')
            const endpointMatches = normalizedConfigured === normalizedListening

            console.log('')
            console.log('=== MIAOMC Mock Verifier & Info Server 已启动 ===')
            console.log(`Web 调试控制台 : ${started.url}/`)
            console.log(`Mock Info 接口 : ${started.endpointUrl}`)
            console.log(`鉴权模式       : ${authMode}`)
            console.log(`默认玩家组     : ${cliOpts.defaultRole || 'member'}`)
            if (endpointMatches) {
                console.log(`.env 状态      : APP_INFO_ENDPOINT 已匹配 (${env.infoEndpoint})`)
            } else {
                console.log(`.env 状态      : 当前 APP_INFO_ENDPOINT=${env.infoEndpoint || '(未设置)'}`)
                console.log(`                 如需让 passport/server 连到此 mock，请在 .env 中配置:`)
                console.log(`                 APP_INFO_ENDPOINT=${started.endpointUrl}`)
            }
            console.log('')
        } catch (err) {
            console.error(err instanceof Error ? err.message : String(err))
            process.exit(1)
        }
    })()
}
