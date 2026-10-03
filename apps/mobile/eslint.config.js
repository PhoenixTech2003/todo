// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'convex/_generated/*', 'convex/betterAuth/_generated/*'],
  },
  {
    // The state layer and backend are shared with the web app, which writes
    // array types as Array<T>.
    rules: { '@typescript-eslint/array-type': ['warn', { default: 'generic' }] },
  },
])
