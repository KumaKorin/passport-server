import { execSync } from 'node:child_process'

import { defineConfig } from 'tsup'

const commitHash = execSync('git rev-parse --short=6 HEAD').toString().trim()
const currentVersion = process.env.npm_package_version || '0.0.0'
const buildVersion = `${commitHash}:${currentVersion}`

export default defineConfig({
    entry: ['src/app.ts'],
    format: ['esm'],
    dts: true,
    clean: true,
    minify: true,
    minifyIdentifiers: true,
    sourcemap: true,

    target: 'node22',
    tsconfig: './tsconfig.json',

    external: ['@prisma/client', 'bcrypt', '@fastify/cookie', '@fastify/cors'],

    env: {
        version: buildVersion
    },

    shims: true,
    esbuildOptions(options) {
        options.platform = 'node'
        options.banner = {
            js: `import { createRequire } from 'module';
const require = createRequire(import.meta.url);`
        }
    }
})
