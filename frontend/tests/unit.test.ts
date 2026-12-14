import { baghdadInputToIso, formatBaghdad, isoToBaghdadInput } from '../src/lib/time'
import { profileSchema, registerSchema } from '../src/lib/schemas'

describe('Asia/Baghdad display and input anchoring', () => {
  it('shows 12:00 UTC as 15:00 in clean Erbil local time without raw IANA zone suffix', () => {
    const s = formatBaghdad('2026-12-01T12:00:00Z')
    expect(s).toContain('15:00')
    expect(s).not.toContain('Asia/Baghdad')
  })

  it('anchors datetime-local input to +03:00 and formats Baghdad local wall time', () => {
    expect(baghdadInputToIso('2027-03-15T14:30')).toBe('2027-03-15T14:30:00+03:00')
    expect(isoToBaghdadInput('2027-03-15T11:30:00Z')).toBe('2027-03-15T14:30')
  })
})

describe('validation schemas', () => {
  it('rejects short or >72-byte passwords and bad emails', () => {
    expect(
      registerSchema.safeParse({ displayName: 'A', email: 'nope', password: 'short' }).success,
    ).toBe(false)
    expect(
      registerSchema.safeParse({
        displayName: 'A',
        email: 'student@example.test',
        password: 'x'.repeat(73),
      }).success,
    ).toBe(false)
  })

  it('rejects out-of-range year and empty name or department', () => {
    const base = { displayName: 'A', department: 'Engineering' }
    expect(profileSchema.safeParse({ ...base, yearOfStudy: 7 }).success).toBe(false)
    expect(profileSchema.safeParse({ ...base, displayName: '  ', yearOfStudy: 2 }).success).toBe(false)
    expect(profileSchema.safeParse({ ...base, department: '  ', yearOfStudy: 2 }).success).toBe(false)
    expect(profileSchema.safeParse({ ...base, yearOfStudy: 2 }).success).toBe(true)
  })
})
