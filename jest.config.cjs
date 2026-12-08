/** @type {import('ts-jest').JestConfigWithTsJest} */
const { pathsToModuleNameMapper } = require('ts-jest')
const { compilerOptions } = require('./tsconfig.json')

module.exports = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/src'],
    testMatch: ['**/test/**/*.test.ts'],
    clearMocks: true,
    moduleFileExtensions: ['ts', 'js', 'json'],
    moduleNameMapper: pathsToModuleNameMapper(compilerOptions.paths || {}, { prefix: '<rootDir>/' }),
    // cookie@2、@fastify/cookie、content-disposition@3 与 uuid@14 涉及 ESM/dynamic import；兼容 pnpm 与普通 node_modules 布局
    transformIgnorePatterns: [
        'node_modules[\\\\/](?!\\.pnpm[\\\\/](?:cookie|@fastify\\+cookie|content-disposition|uuid)@|(?:cookie|@fastify[\\\\/]cookie|content-disposition|uuid)[\\\\/])'
    ],
    transform: {
        '^.+\\.[tj]sx?$': ['ts-jest', { tsconfig: { ...compilerOptions, allowJs: true, module: 'commonjs' } }]
    }
}
