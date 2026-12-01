//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'

export default [
  // Config files sit outside the tsconfig the typed rules read.
  { ignores: ['eslint.config.js', 'prettier.config.js'] },
  ...tanstackConfig,
  {
    // shadcn's generated components keep defensive guards the types call needless.
    files: ['src/components/ui/**'],
    rules: { '@typescript-eslint/no-unnecessary-condition': 'off' },
  },
]
