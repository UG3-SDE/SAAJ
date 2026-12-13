import {
  OFFICIAL_DEMO_CATEGORIES,
  filterActiveClubs,
  filterClubs,
  getDiscoveryCategories,
  type Club,
} from '../src/lib/clubs'

const mk = (over: Partial<Club>): Club => ({
  id: 'x',
  name: 'Club',
  category: 'Movie',
  short_description: '',
  description: '',
  archived_at: null,
  member_count: 0,
  is_member: false,
  is_leader: false,
  ...over,
})

describe('filterClubs & filterActiveClubs', () => {
  const clubs = [
    mk({ id: '1', name: 'Cinema Society', category: 'Movie', member_count: 14 }),
    mk({ id: '2', name: 'Robotics Builders', category: 'Engineering', member_count: 22 }),
    mk({ id: '3', name: 'Campus Runners', category: 'Sports', member_count: 9 }),
    mk({
      id: '4',
      name: 'Old Film Society',
      category: 'Movie',
      archived_at: '2026-01-01T00:00:00Z',
      member_count: 5,
    }),
  ]

  it('hides archived clubs by default and unconditionally in filterActiveClubs', () => {
    expect(filterClubs(clubs, '', '', false).map((c) => c.id)).toEqual(['1', '2', '3'])
    expect(filterActiveClubs(clubs, '', '').map((c) => c.id)).toEqual(['1', '2', '3'])
  })

  it('includes archived clubs only when explicitly requested by admin/historical helpers', () => {
    expect(filterClubs(clubs, '', '', true)).toHaveLength(4)
  })

  it('searches case-insensitively by name or category and trims whitespace', () => {
    expect(filterActiveClubs(clubs, '  cinema ', '').map((c) => c.id)).toEqual(['1'])
    expect(filterActiveClubs(clubs, '  ENGINEERING ', '').map((c) => c.id)).toEqual(['2'])
  })

  it('combines search and category filters accurately', () => {
    expect(filterActiveClubs(clubs, 'society', 'Movie').map((c) => c.id)).toEqual(['1'])
    expect(filterActiveClubs(clubs, 'society', 'Sports')).toEqual([])
  })

  it('includes all four official demonstration categories plus custom active categories', () => {
    const custom = [...clubs, mk({ id: '5', name: 'Chess Circle', category: 'Strategy' })]
    const cats = getDiscoveryCategories(custom)
    for (const official of OFFICIAL_DEMO_CATEGORIES) {
      expect(cats).toContain(official)
    }
    expect(cats).toContain('Strategy')
  })
})
