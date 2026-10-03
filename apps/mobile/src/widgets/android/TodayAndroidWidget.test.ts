/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { buildWidgetTree } from 'react-native-android-widget/src/api/build-widget-tree'
import { FlexWidget } from 'react-native-android-widget/src/widgets/FlexWidget'
import { OverlapWidget } from 'react-native-android-widget/src/widgets/OverlapWidget'
import { SvgWidget } from 'react-native-android-widget/src/widgets/SvgWidget'
import { TextWidget } from 'react-native-android-widget/src/widgets/TextWidget'
import { agendaProps, signedOutProps } from '../agenda'
import type { TodayWidgetProps } from '../agenda'
import type { ComponentType } from 'react'

vi.mock('react-native', () => ({ Image: {} }))

const require = createRequire(import.meta.url)
const { transformSync } = require('@babel/core')
const source = readFileSync(
  new URL('./TodayAndroidWidget.tsx', import.meta.url),
  'utf8',
)

function compiledWidget(code: string): ComponentType<TodayWidgetProps> {
  // Exercise the production compiler, then the library's actual headless serializer.
  const result = transformSync(code, {
    filename: 'TodayAndroidWidget.tsx',
    configFile: false,
    babelrc: false,
    plugins: [
      ['babel-plugin-react-compiler', { target: '19' }],
      ['@babel/plugin-transform-typescript', { isTSX: true }],
      ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }],
      '@babel/plugin-transform-modules-commonjs',
    ],
  })
  const exports: { TodayAndroidWidget?: ComponentType<TodayWidgetProps> } = {}
  new Function('require', 'exports', result.code)(
    (name: string) =>
      name === 'react-native-android-widget'
        ? { FlexWidget, OverlapWidget, SvgWidget, TextWidget }
        : require(name),
    exports,
  )
  return exports.TodayAndroidWidget!
}

describe('Android overview headless rendering', () => {
  it('reproduces the compiler hook failure without the opt-out', () => {
    const widget = compiledWidget(source.replace("'use no memo'", ''))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() =>
        buildWidgetTree(createElement(widget, signedOutProps)),
      ).toThrow()
    } finally {
      log.mockRestore()
    }
  })

  it.each([
    ['signed out', signedOutProps],
    ['empty day', agendaProps({})],
  ] as const)(
    'serializes %s into a visible native layout after compilation',
    (_, props) => {
      const tree = buildWidgetTree(createElement(compiledWidget(source), props))
      expect(tree.type).toBe('LinearLayoutWidget')
      const json = JSON.stringify(tree)
      expect(json).toContain('DAILY OVERVIEW')
      expect(json).toContain(props.signedIn ? 'Plan your day' : 'Sign in')
      expect(json).toContain('#111111')
    },
  )
})
