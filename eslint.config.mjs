module.exports = {
    root: true,

    env: {
        node: true,
        browser: true,
        es2021: true,
    },

    extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended', 'plugin:prettier/recommended'],

    parser: '@typescript-eslint/parser',

    parserOptions: {
        sourceType: 'module',
        ecmaVersion: 2022,
    },

    plugins: ['@typescript-eslint'],

    rules: {
        '@typescript-eslint/no-explicit-any': 'on',
        '@typescript-eslint/no-var-requires': 'on',
        '@typescript-eslint/no-empty-function': 'off',
    },
}
