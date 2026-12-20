import { expect, it } from 'vitest'
import { signInUrl } from './sign-in-url'

const origin = 'https://todo.example'

it('returns an absolute callback to Today', () => {
  expect(signInUrl(origin)).toBe(origin + '/today')
  expect(signInUrl(origin, '/today')).toBe(origin + '/today')
})

it('keeps the requested page, parameters and fragment', () => {
  const path = '/connect/desktop?port=1234&name=a%20b#open'
  expect(signInUrl(origin, path)).toBe(origin + path)
  expect(signInUrl(origin, origin + path)).toBe(origin + path)
})

it.each([
  '//other.example',
  '/\\other.example',
  'https://other.example',
  'https://[',
  'javascript:void(0)',
])('ignores invalid or external targets like %s', (target) => {
  expect(signInUrl(origin, target)).toBe(origin + '/today')
})
