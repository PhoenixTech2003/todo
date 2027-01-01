import { expect, it } from 'vitest'
import { movedSignInPage, signInUrl } from './sign-in-url'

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

it('moves sign-in off the old address, keeping where it was headed', () => {
  const path = '/connect/desktop?port=1234&state=abc'
  const moved = new URL(
    movedSignInPage('todo-henna-delta-73.vercel.app', path)!,
  )
  expect(moved.origin + moved.pathname).toBe(
    'https://todo.chiyembekezo.dev/signup',
  )
  expect(moved.searchParams.get('redirectUrl')).toBe(path)
  expect(signInUrl(moved.origin, path)).toBe(moved.origin + path)
})

it('leaves sign-in alone everywhere else', () => {
  expect(movedSignInPage('todo.chiyembekezo.dev', '/today')).toBeNull()
  expect(movedSignInPage('localhost:3000')).toBeNull()
})
