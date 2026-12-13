import { studyGroupSchema } from '../src/lib/schemas'
import { deriveGroupStatus, filterStudyGroups, type StudyGroup } from '../src/lib/studyGroups'

const mockGroup = (overrides: Partial<StudyGroup>): StudyGroup => ({
  id: 'group-1',
  title: 'Calculus Review',
  topic: 'Calculus I',
  description: 'Midterm practice',
  meeting_at: new Date(Date.now() + 86400000).toISOString(), // 1 day in future
  location: 'Room 101',
  capacity: 5,
  organizer_id: 'user-1',
  organizer_name: 'Aland',
  club_id: null,
  club_name: null,
  status: 'scheduled',
  member_count: 1,
  is_member: true,
  is_organizer: true,
  ...overrides,
})

describe('deriveGroupStatus', () => {
  it('keeps archived groups out of student discovery even when their meeting is in the future', () => {
    const archived = mockGroup({ status: 'archived' })
    expect(deriveGroupStatus(archived)).toBe('archived')
    expect(filterStudyGroups([archived], {})).toEqual([])
  })

  it('returns cancelled when status is cancelled', () => {
    const g = mockGroup({ status: 'cancelled' })
    expect(deriveGroupStatus(g)).toBe('cancelled')
  })

  it('returns past when meeting time is in the past', () => {
    const g = mockGroup({
      meeting_at: new Date(Date.now() - 3600000).toISOString(),
    })
    expect(deriveGroupStatus(g)).toBe('past')
  })

  it('returns full when member count reaches capacity', () => {
    const g = mockGroup({ member_count: 5, capacity: 5 })
    expect(deriveGroupStatus(g)).toBe('full')
  })

  it('returns available when upcoming, scheduled, and spaces remain', () => {
    const g = mockGroup({ member_count: 3, capacity: 5 })
    expect(deriveGroupStatus(g)).toBe('available')
  })
})

describe('filterStudyGroups', () => {
  const groups: StudyGroup[] = [
    mockGroup({ id: '1', title: 'Calculus Review', topic: 'Calculus I', member_count: 2, capacity: 5 }),
    mockGroup({ id: '2', title: 'Programming Hack', topic: 'Python', club_id: 'club-eng', club_name: 'Engineering Club', member_count: 5, capacity: 5 }),
    mockGroup({ id: '3', title: 'Old Session', topic: 'History', meeting_at: new Date(Date.now() - 86400000).toISOString() }),
    mockGroup({ id: '4', title: 'Cancelled Physics', topic: 'Physics', status: 'cancelled' }),
  ]

  it('filters by upcoming tab by default', () => {
    const result = filterStudyGroups(groups, { tab: 'upcoming' })
    expect(result.map((g) => g.id)).toEqual(['1', '2'])
  })

  it('filters by past tab', () => {
    const result = filterStudyGroups(groups, { tab: 'past' })
    expect(result.map((g) => g.id)).toEqual(['3'])
  })

  it('filters by cancelled tab', () => {
    const result = filterStudyGroups(groups, { tab: 'cancelled' })
    expect(result.map((g) => g.id)).toEqual(['4'])
  })

  it('filters by topic', () => {
    const result = filterStudyGroups(groups, { tab: 'upcoming', topic: 'Python' })
    expect(result.map((g) => g.id)).toEqual(['2'])
  })

  it('filters by club association', () => {
    const clubResult = filterStudyGroups(groups, { tab: 'upcoming', clubId: 'club-eng' })
    expect(clubResult.map((g) => g.id)).toEqual(['2'])

    const independentResult = filterStudyGroups(groups, { tab: 'upcoming', clubId: 'independent' })
    expect(independentResult.map((g) => g.id)).toEqual(['1'])
  })

  it('filters by availability', () => {
    const available = filterStudyGroups(groups, { tab: 'upcoming', availability: 'available' })
    expect(available.map((g) => g.id)).toEqual(['1'])

    const full = filterStudyGroups(groups, { tab: 'upcoming', availability: 'full' })
    expect(full.map((g) => g.id)).toEqual(['2'])
  })

  it('searches by keyword matching title or topic', () => {
    const result = filterStudyGroups(groups, { tab: 'upcoming', search: 'calc' })
    expect(result.map((g) => g.id)).toEqual(['1'])
  })
})

describe('studyGroupSchema validation', () => {
  it('rejects meeting times in the past', () => {
    const invalid = {
      title: 'Math',
      topic: 'Math',
      description: '',
      meetingAt: new Date(Date.now() - 60000).toISOString(),
      location: 'Library',
      capacity: 5,
    }
    expect(studyGroupSchema.safeParse(invalid).success).toBe(false)
  })

  it('rejects capacity below 2 or above 100', () => {
    const base = {
      title: 'Valid Title',
      topic: 'Valid Topic',
      description: '',
      meetingAt: new Date(Date.now() + 86400000).toISOString(),
      location: 'Lab A',
    }
    expect(studyGroupSchema.safeParse({ ...base, capacity: 1 }).success).toBe(false)
    expect(studyGroupSchema.safeParse({ ...base, capacity: 101 }).success).toBe(false)
    expect(studyGroupSchema.safeParse({ ...base, capacity: 6 }).success).toBe(true)
  })

  it('rejects empty title or location', () => {
    const base = {
      meetingAt: new Date(Date.now() + 86400000).toISOString(),
      capacity: 5,
      description: '',
    }
    expect(studyGroupSchema.safeParse({ ...base, title: '  ', topic: 'Physics', location: 'Hall' }).success).toBe(false)
    expect(studyGroupSchema.safeParse({ ...base, title: 'Physics Prep', topic: '', location: 'Hall' }).success).toBe(false)
    expect(studyGroupSchema.safeParse({ ...base, title: 'Physics Prep', topic: 'Physics', location: '  ' }).success).toBe(false)
  })
})

