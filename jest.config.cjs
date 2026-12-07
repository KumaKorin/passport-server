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
    // cookie@2 与 content-disposition@3 仅提供 ESM 产物（分别由 light-my-request 和 @fastify/static 加载）；兼容 pnpm 与普通 node_modules 布局
    transformIgnorePatterns: [
        'node_modules[\\\\/](?!\\.pnpm[\\\\/](?:cookie|content-disposition)@|(?:cookie|content-disposition)[\\\\/])'
    ],
    transform: {
        '^.+\\.[tj]sx?$': ['ts-jest', { tsconfig: { ...compilerOptions, allowJs: true } }]
    }
}
