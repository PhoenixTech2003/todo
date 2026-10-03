/// <reference types="node" />
import { existsSync, realpathSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { resolve } = require('metro-resolver')
const { getDefaultConfig } = require('expo/metro-config')
const root = fileURLToPath(new URL('../../', import.meta.url))
const { resolver } = getDefaultConfig(root)

describe('widget platform resolution', () => {
  it.each([
    ['android', './src/widgets/register', 'register.android.tsx'],
    ['android', './src/widgets/today', 'today.android.tsx'],
    ['ios', './src/widgets/today', 'today.ios.ts'],
    ['web', './src/widgets/today', 'today.tsx'],
  ])('loads %s %s from %s', (platform, moduleName, filename) => {
    const result = resolve(
      {
        ...resolver,
        originModulePath: `${root}index.ts`,
        preferNativePlatform: true,
        redirectModulePath: (path: string) => path,
        getPackageForModule: () => null,
        fileSystemLookup: (path: string) =>
          existsSync(path)
            ? {
                exists: true,
                type: statSync(path).isDirectory() ? 'd' : 'f',
                realPath: realpathSync(path),
              }
            : { exists: false },
      },
      moduleName,
      platform,
    )
    expect(result.filePath).toBe(`${root}src/widgets/${filename}`)
  })
})
