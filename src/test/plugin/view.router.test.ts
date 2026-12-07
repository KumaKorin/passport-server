import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { UserGlobalRole } from '@generated/prisma/enums'
import { viewRouter } from '@plugin/router/view.router'
import { structuredResponse } from '@util/common.util'
import Fastify, { FastifyInstance } from 'fastify'

jest.mock('@plugin/hook/session.hook', () => ({
    sessionHook: async (req: { headers: Record<string, string | undefined>; session?: unknown }) => {
        const raw = req.headers['x-test-session']
        req.session = raw ? JSON.parse(raw) : undefined
    }
}))

jest.mock('@util/logger.util', () => ({
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }
}))

const sessionHeader = (globalRole: UserGlobalRole, isPrimary: boolean = false) =>
    JSON.stringify({ token: 'test-token', data: { userId: 'user-1', globalRole, isPrimary } })

describe('view.router', () => {
    describe('API-only fallback when assets directory has no index.html', () => {
        let app: FastifyInstance
        let emptyDir: string

        beforeAll(async () => {
            emptyDir = mkdtempSync(path.join(os.tmpdir(), 'passport-view-empty-'))
            app = Fastify()
            app.get('/api/v1/ping', async () => ({ pong: true }))
            await app.register(viewRouter, { viewDir: emptyDir })
            app.setNotFoundHandler(async (_req, reply) =>
                reply.status(404).send(structuredResponse(false, 404, 'Not Found'))
            )
            await app.ready()
        })

        afterAll(async () => {
            await app.close()
            rmSync(emptyDir, { recursive: true, force: true })
        })

        it('does not mount static routes and keeps API-only 404 behavior', async () => {
            const pingRes = await app.inject({ method: 'GET', url: '/api/v1/ping' })
            expect(pingRes.statusCode).toBe(200)

            const rootRes = await app.inject({ method: 'GET', url: '/' })
            expect(rootRes.statusCode).toBe(404)
            expect(rootRes.json().status).toBe(false)
        })
    })

    describe('Static hosting with main SPA and role-guarded /admin SPA', () => {
        let app: FastifyInstance
        let tempRoot: string
        let viewDir: string

        beforeAll(async () => {
            tempRoot = mkdtempSync(path.join(os.tmpdir(), 'passport-view-test-'))
            viewDir = path.join(tempRoot, 'view')
            mkdirSync(path.join(viewDir, 'assets'), { recursive: true })
            mkdirSync(path.join(viewDir, 'admin', 'assets'), { recursive: true })

            writeFileSync(path.join(tempRoot, 'secret.txt'), 'TOP_SECRET')
            writeFileSync(path.join(viewDir, 'index.html'), '<!doctype html><html><body>MAIN_SPA</body></html>')
            writeFileSync(path.join(viewDir, 'assets', 'main-abc123.js'), 'console.log("MAIN_JS")')
            writeFileSync(
                path.join(viewDir, 'admin', 'index.html'),
                '<!doctype html><html><body>ADMIN_SPA</body></html>'
            )
            writeFileSync(path.join(viewDir, 'admin', 'assets', 'admin-xyz789.js'), 'console.log("ADMIN_JS")')

            app = Fastify()
            // 模拟全局 preHandler 的 challengeHook：若未豁免则拦截返回 418
            app.addHook('preHandler', async (req, reply) => {
                if (req.challenge?.enabled !== false) {
                    return reply.status(418).send({ challenged: true })
                }
            })

            app.register(
                async (v1) => {
                    v1.get('/ping', async () => ({ ok: true }))
                },
                { prefix: '/api/v1' }
            )
            await app.register(viewRouter, { viewDir })
            app.setNotFoundHandler(async (_req, reply) =>
                reply.status(404).send(structuredResponse(false, 404, 'Not Found'))
            )
            await app.ready()
        })

        afterAll(async () => {
            await app.close()
            rmSync(tempRoot, { recursive: true, force: true })
        })

        it('serves main SPA index and immutable assets while exempting challengeHook', async () => {
            const rootRes = await app.inject({ method: 'GET', url: '/' })
            expect(rootRes.statusCode).toBe(200)
            expect(rootRes.body).toContain('MAIN_SPA')
            expect(rootRes.headers['cache-control']).toBe('no-cache')

            const spaRes = await app.inject({ method: 'GET', url: '/dashboard/security' })
            expect(spaRes.statusCode).toBe(200)
            expect(spaRes.body).toContain('MAIN_SPA')

            const assetRes = await app.inject({ method: 'GET', url: '/assets/main-abc123.js' })
            expect(assetRes.statusCode).toBe(200)
            expect(assetRes.body).toContain('MAIN_JS')
            expect(assetRes.headers['cache-control']).toBe('public, max-age=31536000, immutable')

            const missingAssetRes = await app.inject({ method: 'GET', url: '/assets/missing.js' })
            expect(missingAssetRes.statusCode).toBe(404)
        })

        it('never intercepts /api/* routes and preserves challengeHook on API routes', async () => {
            // /api/v1/ping 仍应受到全局 challengeHook 保护（返回 418）
            const apiRes = await app.inject({ method: 'GET', url: '/api/v1/ping' })
            expect(apiRes.statusCode).toBe(418)

            // 未匹配的 /api/* 返回 JSON 404，而不是 index.html
            const missingApiRes = await app.inject({ method: 'GET', url: '/api/v1/nonexistent' })
            expect(missingApiRes.statusCode).toBe(404)
            expect(missingApiRes.json()).toMatchObject({ status: false, code: 404 })
        })

        it('falls back to main SPA (not admin SPA) on /admin navigation for unauthenticated, member, and moderator callers', async () => {
            const cases: Array<Record<string, string>> = [
                {},
                { 'x-test-session': sessionHeader(UserGlobalRole.member, true) },
                { 'x-test-session': sessionHeader(UserGlobalRole.moderator, true) }
            ]

            for (const headers of cases) {
                for (const url of ['/admin', '/admin/', '/admin/users']) {
                    const res = await app.inject({ method: 'GET', url, headers })
                    expect(res.statusCode).toBe(200)
                    expect(res.body).toContain('MAIN_SPA')
                    expect(res.body).not.toContain('ADMIN_SPA')
                    expect(res.headers['cache-control']).toBe('private, no-store')
                    expect(res.headers.vary).toContain('Cookie')
                }
            }
        })

        it('returns 404 for /admin static assets and /admin/index.html when caller is not staff/owner', async () => {
            const cases: Array<Record<string, string>> = [
                {},
                { 'x-test-session': sessionHeader(UserGlobalRole.member, true) },
                { 'x-test-session': sessionHeader(UserGlobalRole.moderator, true) }
            ]

            for (const headers of cases) {
                const jsRes = await app.inject({ method: 'GET', url: '/admin/assets/admin-xyz789.js', headers })
                expect(jsRes.statusCode).toBe(404)

                const htmlRes = await app.inject({ method: 'GET', url: '/admin/index.html', headers })
                expect(htmlRes.statusCode).toBe(404)
            }
        })

        it('serves admin SPA and private immutable admin assets for staff and owner even without primary session', async () => {
            for (const role of [UserGlobalRole.staff, UserGlobalRole.owner]) {
                const headers = { 'x-test-session': sessionHeader(role, false) }

                const pageRes = await app.inject({ method: 'GET', url: '/admin/profiles/123', headers })
                expect(pageRes.statusCode).toBe(200)
                expect(pageRes.body).toContain('ADMIN_SPA')
                expect(pageRes.headers['cache-control']).toBe('private, no-store')
                expect(pageRes.headers.vary).toContain('Cookie')

                const jsRes = await app.inject({ method: 'GET', url: '/admin/assets/admin-xyz789.js', headers })
                expect(jsRes.statusCode).toBe(200)
                expect(jsRes.body).toContain('ADMIN_JS')
                expect(jsRes.headers['cache-control']).toBe('private, max-age=31536000, immutable')
                expect(jsRes.headers.vary).toContain('Cookie')
            }
        })

        it('blocks path traversal attempts', async () => {
            const adminHeaders = { 'x-test-session': sessionHeader(UserGlobalRole.owner, true) }

            for (const url of ['/%2e%2e/secret.txt', '/admin/%2e%2e/%2e%2e/secret.txt']) {
                const res = await app.inject({ method: 'GET', url, headers: adminHeaders })
                expect(res.statusCode).toBe(404)
                expect(res.body).not.toContain('TOP_SECRET')
            }
        })
    })
})
