import { describe, expect, it } from 'vitest';
import { formatRelative, parseUtc } from './time.js';

describe('parseUtc', () => {
  it('treats timestamps without a timezone as UTC (backend sends naive datetimes)', () => {
    expect(parseUtc('2026-11-30T10:00:00').toISOString()).toBe('2026-11-30T10:00:00.000Z');
    expect(parseUtc('2026-11-30T10:00:00.123456').toISOString()).toBe('2026-11-30T10:00:00.123Z');
  });
  it('keeps explicit timezones', () => {
    expect(parseUtc('2026-11-30T10:00:00Z').toISOString()).toBe('2026-11-30T10:00:00.000Z');
    expect(parseUtc('2026-11-30T11:00:00+01:00').toISOString()).toBe('2026-11-30T10:00:00.000Z');
  });
  it('returns an invalid date for garbage', () => {
    expect(Number.isNaN(parseUtc('nope').getTime())).toBe(true);
    expect(Number.isNaN(parseUtc(null).getTime())).toBe(true);
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  it('formats minutes, hours and days', () => {
    expect(formatRelative(new Date('2026-11-30T11:55:00Z'), now)).toBe('5 min ago');
    expect(formatRelative(new Date('2026-11-30T07:00:00Z'), now)).toBe('5 h ago');
    expect(formatRelative(new Date('2026-11-28T12:00:00Z'), now)).toBe('2 d ago');
  });
});
