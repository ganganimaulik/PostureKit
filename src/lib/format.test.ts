import { describe, expect, it } from 'vitest'
import {
  ageInYears,
  formatBytes,
  formatDate,
  formatDateTime,
  sexLabel,
  todayIsoDate,
} from './format'

describe('dates', () => {
  it('formats calendar dates as "01 Oct 2026" without time-zone shifts', () => {
    expect(formatDate('2026-10-01')).toBe('01 Oct 2026')
    expect(formatDate('2026-09-30')).toBe('30 Sep 2026')
    expect(formatDate(new Date(2027, 0, 5))).toBe('05 Jan 2027')
  })

  it('formats timestamps with a 12-hour time', () => {
    expect(formatDateTime(new Date(2026, 9, 1, 14, 5))).toBe('01 Oct 2026, 2:05 pm')
  })

  it('gives today as YYYY-MM-DD', () => {
    expect(todayIsoDate(new Date(2026, 0, 9, 23, 59))).toBe('2026-01-09')
  })

  it('counts whole years, including around the birthday', () => {
    expect(ageInYears('1990-04-12', new Date(2026, 3, 11))).toBe(35)
    expect(ageInYears('1990-04-12', new Date(2026, 3, 12))).toBe(36)
    expect(ageInYears('2000-02-29', new Date(2026, 1, 28))).toBe(25)
    expect(ageInYears('2000-02-29', new Date(2026, 2, 1))).toBe(26)
  })
})

describe('formatBytes', () => {
  it('uses B, KB, MB and GB', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(18_227)).toBe('17.8 KB')
    expect(formatBytes(4.5 * 1024 * 1024)).toBe('4.5 MB')
    expect(formatBytes(200.5 * 1024 ** 3)).toBe('200.5 GB')
  })
})

describe('sexLabel', () => {
  it('labels every option', () => {
    expect(sexLabel('unspecified')).toBe('Not specified')
    expect(sexLabel('female')).toBe('Female')
  })
})
