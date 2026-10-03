// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config')
const { withNativewind } = require('nativewind/metro')

// Palette variables change with the colour scheme (see src/global.css), so
// they must stay variables instead of being inlined at build time.
const palette = [
  'background',
  'foreground',
  'card',
  'task-background',
  'control-border',
  'muted',
  'muted-foreground',
  'primary',
  'primary-foreground',
  'destructive',
  'destructive-foreground',
  'checkbox-foreground',
  'border',
  'hairline',
  'sunken',
  'medium',
  'low',
  'success',
].map((name) => `--color-${name}`)

module.exports = withNativewind(getDefaultConfig(__dirname), {
  inlineVariables: { exclude: palette },
})
