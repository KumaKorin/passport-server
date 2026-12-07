import { existsSync, statSync } from 'node:fs'
import path from 'node:path'

import fastifyStatic from '@fastify/static'
import { UserGlobalRole } from '@generated/prisma/enums'
import { sessionHook } from '@plugin/hook/session.hook'
import { structuredResponse } from '@util/common.util'
import { logger } from '@util/logger.util'
import { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'

export interface ViewRouterOptions {
    viewDir?: string
}

const ADMIN_ALLOWED_ROLES = new Set<UserGlobalRole>([UserGlobalRole.staff, UserGlobalRole.owner])

const resolveDefaultViewDir = () => {
    const configured = process.env.APP_VIEW_DIR?.trim()
    return path.resolve(process.cwd(), configured || 'assets/view')
}

const hasFileExtension = (pathname: string) => /\/[^/]+\.[^/]+$/.test(pathname)

const resolveSafeRelativeFile = (baseDir: string, rawPath: string): string | null => {
    let decoded: string
    try {
        decoded = decodeURIComponent(rawPath)
    } catch {
        return null
    }

    if (decoded.includes('\0') || decoded.includes('\\')) {
        return null
    }

    const stripped = decoded.replace(/^\/+/, '')
    if (!stripped) {
        return null
    }

    const resolvedBase = path.resolve(baseDir)
    const resolvedTarget = path.resolve(resolvedBase, stripped)
    if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)) {
        return null
    }

    try {
        if (!statSync(resolvedTarget).isFile()) {
            return null
        }
    } catch {
        return null
    }

    return path.relative(resolvedBase, resolvedTarget).split(path.sep).join('/')
}

const isAdminSession = async (req: FastifyRequest, reply: FastifyReply): Promise<boolean> => {
    await sessionHook(req, reply)
    const role = req.session?.data?.globalRole
    return Boolean(role && ADMIN_ALLOWED_ROLES.has(role))
}

const sendNotFound = (reply: FastifyReply) => reply.status(404).send(structuredResponse(false, 404, 'Not Found'))

export const viewRouter: FastifyPluginAsync<ViewRouterOptions> = async (
    fastify: FastifyInstance,
    options: ViewRouterOptions
) => {
    const viewDir = path.resolve(options.viewDir ?? resolveDefaultViewDir())
    const mainIndexPath = path.join(viewDir, 'index.html')
    const adminIndexPath = path.join(viewDir, 'admin', 'index.html')

    const hasMainView = existsSync(mainIndexPath)
    const hasAdminView = existsSync(adminIndexPath)

    if (!hasMainView && !hasAdminView) {
        logger.info('router/view', 'Frontend static assets not found, running in API-only mode', { viewDir })
        return
    }

    logger.info('router/view', 'Frontend static hosting enabled', {
        viewDir,
        hasMainView,
        hasAdminView
    })

    // 使用 serve: false 仅启用安全的 reply.sendFile，避免通配路由绕过 /admin 权限校验直接暴露后台资源
    await fastify.register(fastifyStatic, {
        root: viewDir,
        serve: false,
        cacheControl: false,
        dotfiles: 'ignore'
    })

    // 静态页面与前端资源豁免全局人机质询，防止触发 999 时前端页面与人机验证组件本身无法加载
    fastify.addHook('onRequest', async (req) => {
        req.challenge = { enabled: false }
    })

    const sendMainIndex = (reply: FastifyReply, cacheControl: string) => {
        if (!hasMainView) {
            return sendNotFound(reply)
        }
        reply.header('Cache-Control', cacheControl)
        return reply.sendFile('index.html')
    }

    const handleAdminRequest = async (req: FastifyRequest, reply: FastifyReply) => {
        const pathname = req.url.split('?')[0] || '/admin'

        // 响应依赖管理员 Cookie 身份，禁止任何中间代理缓存
        reply.header('Vary', 'Cookie')

        if (!hasAdminView) {
            if (hasFileExtension(pathname)) {
                return sendNotFound(reply)
            }
            return sendMainIndex(reply, 'private, no-store')
        }

        const isAdmin = await isAdminSession(req, reply)

        // /admin 下的具体静态资源（如 /admin/assets/*.js、/admin/index.html）：非管理员直接返回 404，防止泄露后台源码
        if (hasFileExtension(pathname)) {
            if (!isAdmin) {
                return sendNotFound(reply)
            }

            const relInAdmin = resolveSafeRelativeFile(path.join(viewDir, 'admin'), pathname.slice('/admin'.length))
            if (!relInAdmin) {
                return sendNotFound(reply)
            }

            if (relInAdmin.startsWith('assets/')) {
                reply.header('Cache-Control', 'private, max-age=31536000, immutable')
            } else {
                reply.header('Cache-Control', 'private, no-store')
            }

            return reply.sendFile(`admin/${relInAdmin}`)
        }

        // /admin 与 /admin/* 页面导航：管理员返回后台 SPA，非管理员回落主站 SPA（由前端渲染普通 404 页，完全隐藏后台存在）
        reply.header('Cache-Control', 'private, no-store')
        if (isAdmin) {
            return reply.sendFile('admin/index.html')
        }
        return sendMainIndex(reply, 'private, no-store')
    }

    const handleMainRequest = async (req: FastifyRequest, reply: FastifyReply) => {
        const pathname = req.url.split('?')[0] || '/'

        // 绝不拦截 /api/*，未匹配的 API 请求一律返回 JSON 404
        if (pathname === '/api' || pathname.startsWith('/api/')) {
            return sendNotFound(reply)
        }

        if (pathname === '/admin' || pathname.startsWith('/admin/')) {
            return handleAdminRequest(req, reply)
        }

        if (!hasMainView) {
            return sendNotFound(reply)
        }

        if (hasFileExtension(pathname)) {
            const relPath = resolveSafeRelativeFile(viewDir, pathname)
            if (!relPath || relPath === 'admin' || relPath.startsWith('admin/')) {
                return sendNotFound(reply)
            }

            if (relPath.startsWith('assets/')) {
                reply.header('Cache-Control', 'public, max-age=31536000, immutable')
            } else {
                reply.header('Cache-Control', 'no-cache')
            }

            return reply.sendFile(relPath)
        }

        return sendMainIndex(reply, 'no-cache')
    }

    fastify.get('/', handleMainRequest)
    fastify.get('/admin', handleAdminRequest)
    fastify.get('/admin/*', handleAdminRequest)
    fastify.get('/*', handleMainRequest)
}
