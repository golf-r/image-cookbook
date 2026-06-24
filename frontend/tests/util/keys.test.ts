// @vitest-environment happy-dom
//
// Unit tests for util/keys.ts (maskKey).

import { describe, it, expect } from 'vitest';
import { maskKey } from '../../src/lib/util/keys';

describe('maskKey', () => {
  it('returns "" for empty / nullish input', () => {
    expect(maskKey('')).toBe('');
    expect(maskKey('   ')).toBe('');
  });

  it('keeps the first 3 chars and last 2 chars for long keys', () => {
    expect(maskKey('sk-abcdefghij')).toBe('sk-…ij');
    expect(maskKey('sk-abcdefghijklmno')).toBe('sk-…no');
  });

  it('falls back gracefully for short keys', () => {
    expect(maskKey('sk-abc')).toBe('sk-…bc');
  });

  it('trims surrounding whitespace before masking', () => {
    expect(maskKey('  sk-abcdefghij  ')).toBe('sk-…ij');
  });
});