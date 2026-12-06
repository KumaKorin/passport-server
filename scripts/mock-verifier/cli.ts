#!/usr/bin/env tsx

import {
    generateVerifierLink,
    loadVerifierEnv,
    PLAYER_ROLES,
    PlayerRoleName,
    sendVerifierRequest,
    SendVerifierResponse,
    VERIFIER_ACTIONS,
    VerifierAction
} from './crypto'

interface CliArgs {
    name?: string
    uuid?: string
    action: VerifierAction
    role: PlayerRoleName
    ttl: number
    tokenUuid?: string
    token?: string
    oneTime: boolean
    expired: boolean
    badHash: boolean
    passportUrl?: string
    frontendUrl?: string
    server?: string
    noRegister: boolean
    send: boolean
    key?: string
    salt?: string
    json: boolean
    help: boolean
}

const isLocalHost = (hostname: string): boolean => {
    const normalized = hostname.toLowerCase()
    return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '0.0.0.0' || normalized === '::1'
}

const inferMockServerOrigin = (infoEndpoint: string): string => {
    if (!infoEndpoint) return 'http://127.0.0.1:4100'
    try {
        const parsed = new URL(infoEndpoint)
        if (isLocalHost(parsed.hostname)) {
            return parsed.origin
        }
        return 'http://127.0.0.1:4100'
    } catch {
        return 'http://127.0.0.1:4100'
    }
}

const printHelp = (): void => {
    console.log(`
MIAOMC Fake Verifier Link Generator & Client

用法:
  pnpm mock:verifier:gen [options]

选项:
  --name <playerName>        玩家名 (默认: DebugPlayer)
  --uuid <playerUuid>        玩家 UUID (默认: 随机 UUID v4)
  --action <action>          动作: login | bind_player | reset_password | conflict (默认: login)
  --role <role>              向 mock server 注册的玩家组: owner | staff | moderator | member (默认: member)
  --ttl <seconds>            有效期秒数 (默认: 600)
  --token-uuid <uuid>        指定 token_uuid (默认: 随机 UUID v4)
  --token <string>           指定 verifierToken 明文 (默认: 随机 64 位 hex)
  --one-time                 将注册的 token 设为一次性
  --expired                  生成已过期的 expire_at (用于测试过期校验)
  --bad-hash                 故意生成错误的 hash (用于测试完整性校验)
  --passport-url <url>       Passport Server 基地址 (默认: http://localhost:\${APP_PORT})
  --frontend-url <url>       前端 Verifier URL (默认: APP_CORS_ORIGIN 首项 + /verifier)
  --server <url>             Mock Verifier Server 地址 (默认: 从 APP_INFO_ENDPOINT 推断或 http://127.0.0.1:4100)
  --no-register              跳过向 Mock Server 注册 token 和玩家组
  --send                     生成后立即以假 Verifier 客户端身份请求 Passport /api/v1/verifier
  --key <path>               指定加密密钥路径 (默认: keys/private.key)
  --salt <string>            覆盖 APP_VERIFIER_SALT
  --json                     仅输出 JSON 结果
  -h, --help                 显示帮助信息
`)
}

const parseCliArgs = (argv: string[]): CliArgs => {
    const args: CliArgs = {
        action: 'login',
        role: 'member',
        ttl: 600,
        oneTime: false,
        expired: false,
        badHash: false,
        noRegister: false,
        send: false,
        json: false,
        help: false
    }

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]
        const next = argv[i + 1]

        if (arg === '--help' || arg === '-h') {
            args.help = true
        } else if (arg === '--name' && next) {
            args.name = next
            i++
        } else if (arg === '--uuid' && next) {
            args.uuid = next
            i++
        } else if (arg === '--action' && next) {
            if (!(VERIFIER_ACTIONS as readonly string[]).includes(next)) {
                throw new Error(`Invalid --action "${next}". Must be one of: ${VERIFIER_ACTIONS.join(', ')}`)
            }
            args.action = next as VerifierAction
            i++
        } else if (arg === '--role' && next) {
            if (!(PLAYER_ROLES as readonly string[]).includes(next)) {
                throw new Error(`Invalid --role "${next}". Must be one of: ${PLAYER_ROLES.join(', ')}`)
            }
            args.role = next as PlayerRoleName
            i++
        } else if (arg === '--ttl' && next) {
            const ttl = Number(next)
            if (Number.isNaN(ttl)) throw new Error(`Invalid --ttl: ${next}`)
            args.ttl = ttl
            i++
        } else if (arg === '--token-uuid' && next) {
            args.tokenUuid = next
            i++
        } else if (arg === '--token' && next) {
            args.token = next
            i++
        } else if (arg === '--one-time') {
            args.oneTime = true
        } else if (arg === '--expired') {
            args.expired = true
        } else if (arg === '--bad-hash') {
            args.badHash = true
        } else if (arg === '--passport-url' && next) {
            args.passportUrl = next
            i++
        } else if (arg === '--frontend-url' && next !== undefined) {
            args.frontendUrl = next
            i++
        } else if (arg === '--server' && next) {
            args.server = next
            i++
        } else if (arg === '--no-register') {
            args.noRegister = true
        } else if (arg === '--send') {
            args.send = true
        } else if (arg === '--key' && next) {
            args.key = next
            i++
        } else if (arg === '--salt' && next) {
            args.salt = next
            i++
        } else if (arg === '--json') {
            args.json = true
        } else {
            throw new Error(`Unknown or incomplete argument: ${arg}`)
        }
    }

    return args
}

interface RegistrationStatus {
    attempted: boolean
    registered: boolean
    serverOrigin: string
    message: string
}

const registerWithMockServer = async (
    serverOrigin: string,
    payload: {
        token_uuid: string
        token: string
        oneTime: boolean
        player_name: string
        player_uuid: string
        action: string
        role: PlayerRoleName
    }
): Promise<RegistrationStatus> => {
    const base = serverOrigin.replace(/\/+$/, '')
    try {
        const tokenRes = await fetch(`${base}/_debug/tokens`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                token_uuid: payload.token_uuid,
                token: payload.token,
                oneTime: payload.oneTime,
                player_name: payload.player_name,
                player_uuid: payload.player_uuid,
                action: payload.action
            }),
            signal: AbortSignal.timeout(2000)
        })
        if (!tokenRes.ok) {
            return {
                attempted: true,
                registered: false,
                serverOrigin: base,
                message: `Mock server returned HTTP ${tokenRes.status} for /_debug/tokens`
            }
        }

        const roleRes = await fetch(`${base}/_debug/players/${encodeURIComponent(payload.player_uuid)}/group`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ role: payload.role }),
            signal: AbortSignal.timeout(2000)
        })
        if (!roleRes.ok) {
            return {
                attempted: true,
                registered: false,
                serverOrigin: base,
                message: `Token registered, but /_debug/players group returned HTTP ${roleRes.status}`
            }
        }

        return {
            attempted: true,
            registered: true,
            serverOrigin: base,
            message: `已注册到 Mock Server (${base})`
        }
    } catch (err) {
        const detail = err instanceof Error ? err.message : String(err)
        return {
            attempted: true,
            registered: false,
            serverOrigin: base,
            message: `无法连接 Mock Server (${base}): ${detail}。请先运行 pnpm mock:verifier`
        }
    }
}

const main = async (): Promise<void> => {
    const args = parseCliArgs(process.argv.slice(2))
    if (args.help) {
        printHelp()
        return
    }

    const env = loadVerifierEnv()
    const generated = generateVerifierLink({
        playerName: args.name,
        playerUuid: args.uuid,
        action: args.action,
        ttlSec: args.ttl,
        tokenUuid: args.tokenUuid,
        verifierToken: args.token,
        verifierSalt: args.salt,
        keyPath: args.key,
        passportUrl: args.passportUrl,
        frontendUrl: args.frontendUrl,
        expired: args.expired,
        badHash: args.badHash
    })

    const serverOrigin = args.server || inferMockServerOrigin(env.infoEndpoint)
    const registration: RegistrationStatus = args.noRegister
        ? {
              attempted: false,
              registered: false,
              serverOrigin,
              message: '已跳过 (--no-register)'
          }
        : await registerWithMockServer(serverOrigin, {
              token_uuid: generated.payload.token_uuid,
              token: generated.verifierToken,
              oneTime: args.oneTime,
              player_name: generated.payload.player_name,
              player_uuid: generated.payload.player_uuid,
              action: generated.payload.action,
              role: args.role
          })

    let clientResponse: SendVerifierResponse | undefined
    let clientError: string | undefined
    if (args.send) {
        try {
            clientResponse = await sendVerifierRequest(generated.apiUrl)
        } catch (err) {
            clientError = err instanceof Error ? err.message : String(err)
        }
    }

    if (args.json) {
        console.log(
            JSON.stringify(
                {
                    ...generated,
                    role: args.role,
                    registration,
                    ...(clientResponse ? { clientResponse } : {}),
                    ...(clientError ? { clientError } : {})
                },
                null,
                2
            )
        )
        if (clientError) process.exit(1)
        return
    }

    console.log('')
    console.log('=== 生成的假 Verifier 数据 ===')
    console.log('Payload      :', JSON.stringify(generated.payload))
    console.log('Player Role  :', args.role)
    console.log('Token UUID   :', generated.payload.token_uuid)
    console.log('VerifierToken:', generated.verifierToken)
    console.log('Hash         :', generated.hash)
    console.log('Mock 注册    :', registration.registered ? `✓ ${registration.message}` : `⚠ ${registration.message}`)
    console.log('')
    console.log('Passport API URL:')
    console.log(generated.apiUrl)
    if (generated.frontendUrl) {
        console.log('')
        console.log('Frontend Verifier URL:')
        console.log(generated.frontendUrl)
    }
    console.log('')
    console.log('Raw data (Base64):')
    console.log(generated.data)

    if (args.send) {
        console.log('')
        console.log('=== 假 Verifier 客户端请求结果 ===')
        if (clientError) {
            console.error(`请求失败: ${clientError}`)
            process.exit(1)
        }
        if (clientResponse) {
            console.log(`HTTP Status  : ${clientResponse.status} ${clientResponse.statusText}`)
            console.log(
                'Set-Cookie   :',
                clientResponse.setCookies.length > 0 ? clientResponse.setCookies.join(' | ') : '(无)'
            )
            console.log('Response Body:')
            console.log(
                clientResponse.bodyJson ? JSON.stringify(clientResponse.bodyJson, null, 2) : clientResponse.bodyText
            )
        }
    }
    console.log('')
}

main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
})
