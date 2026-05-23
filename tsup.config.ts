import { defineConfig } from 'tsup'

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

    shims: true,
    esbuildOptions(options) {
        options.platform = 'node'
        options.banner = {
            js: `import { createRequire } from 'module';
const require = createRequire(import.meta.url);`
        }
    }
})
