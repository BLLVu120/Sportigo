import { describe, expect, test } from 'vitest'
import { isOriginAllowed } from '../src/app.js'

describe('CORS origin matching', () => {
  const patterns = ['http://localhost:5173', 'https://sportigo-fe.example.app', 'https://*.example.app']

  test('allows exact local and production origins', () => {
    expect(isOriginAllowed('http://localhost:5173', patterns)).toBe(true)
    expect(isOriginAllowed('https://sportigo-fe.example.app', patterns)).toBe(true)
  })

  test('allows HTTPS wildcard subdomains', () => {
    expect(isOriginAllowed('https://sportigo-abc-team.example.app', patterns)).toBe(true)
  })

  test('rejects lookalike domains and insecure preview origins', () => {
    expect(isOriginAllowed('https://example.app.evil.example', patterns)).toBe(false)
    expect(isOriginAllowed('http://sportigo-abc-team.example.app', patterns)).toBe(false)
  })
})
