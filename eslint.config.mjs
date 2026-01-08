// eslint.config.mjs
import js from '@eslint/js'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'
import prettierConfig from 'eslint-config-prettier'
import prettierPlugin from 'eslint-plugin-prettier'
import simpleImportSortPlugin from 'eslint-plugin-simple-import-sort'
import unusedImports from 'eslint-plugin-unused-imports'
import globals from 'globals'

export default [
    {
        ignores: [
            'node_modules/**',
            'dist/**',
            '**/*.min.js',
            'coverage/**',
            'bun.lock',
            'bun.lockb',
            'package-lock.json',
            'yarn.lock',
            'pnpm-lock.yaml'
        ]
    },

    js.configs.recommended,

    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            parser: tsParser,
            parserOptions: {
                sourceType: 'module',
                ecmaVersion: 2022
            },
            globals: {
                ...globals.node
            }
        },
        plugins: {
            '@typescript-eslint': tsPlugin
        },
        rules: {
            ...tsPlugin.configs.recommended.rules,
            '@typescript-eslint/no-unused-vars': [
                'error',
                {
                    varsIgnorePattern: '^_',
                    argsIgnorePattern: '^_'
                }
            ],
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/no-var-requires': 'error',
            '@typescript-eslint/no-empty-function': 'off'
        }
    },
    {
        files: ['**/test/**/*.test.ts'],
        languageOptions: {
            globals: {
                ...globals.node,
                ...globals.jest
            }
        }
    },
    {
        plugins: {
            'simple-import-sort': simpleImportSortPlugin
        },
        rules: {
            // 启用排序规则
            'simple-import-sort/imports': 'error',
            'simple-import-sort/exports': 'error'
        }
    },
    prettierConfig,
    {
        plugins: { prettier: prettierPlugin },
        rules: { 'prettier/prettier': 'error' }
    },
    {
        plugins: {
            'unused-imports': unusedImports
        },
        rules: {
            'no-unused-vars': 'off',
            'unused-imports/no-unused-imports': 'error',
            'unused-imports/no-unused-vars': [
                'warn',
                {
                    vars: 'all',
                    varsIgnorePattern: '^_',
                    args: 'after-used',
                    argsIgnorePattern: '^_'
                }
            ]
        }
    }
]
