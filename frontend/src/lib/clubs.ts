import { apiRequest, extractErrorMessage, collectPages } from './api'

export const OFFICIAL_DEMO_CATEGORIES = [
  'Movie',
  'Engineering',
  'Sports',
  'Medical',
] as const

export interface Club {
  id: string
  name: string
  category: string
  short_description: string
  description: string
  archived_at: string | null
  member_count: number
  is_member: boolean
  is_leader: boolean
}

export interface Announcement {
  id: string
  club_id?: string
  club_name?: string
  title: string
  body: string
  created_at: string
  updated_at: string
  author_id: string | null
  author_name?: string
  profiles: { display_name: string } | null
}

export interface DashboardAnnouncement {
  id: string
  club_id: string
  club_name: string
  author_id: string | null
  author_name: string
  title: string
  body: string
  created_at: string
}

export interface Person {
  user_id: string
  display_name: string
}

export interface ClubViewDto {
  id: string
  name: string
  category: string
  shortDescription: string
  description: string
  archived: boolean
  memberCount: number
  member: boolean
  leader: boolean
}

export interface NoticeDto {
  id: string
  clubId: string
  clubName: string
  title: string
  body: string
  createdAt: string
  updatedAt: string
  authorId: string | null
  authorName: string
}

interface PersonDto {
  id: string
  displayName: string
}

export function mapClubDto(dto: ClubViewDto): Club {
  return {
    id: dto.id,
    name: dto.name,
    category: dto.category,
    short_description: dto.shortDescription ?? '',
    description: dto.description ?? '',
    archived_at: dto.archived ? 'archived' : null,
    member_count: dto.memberCount,
    is_member: dto.member,
    is_leader: dto.leader,
  }
}

export function mapNoticeDto(dto: NoticeDto): Announcement {
  const authorName = dto.authorName || 'Club Leader'
  return {
    id: dto.id,
    club_id: dto.clubId,
    club_name: dto.clubName,
    title: dto.title,
    body: dto.body,
    created_at: dto.createdAt,
    updated_at: dto.updatedAt || dto.createdAt,
    author_id: dto.authorId,
    author_name: authorName,
    profiles: { display_name: authorName },
  }
}

export function errorMessage(e: unknown, fallback: string): string {
  return extractErrorMessage(e, fallback)
}

/**
 * Loads all clubs visible to the signed-in caller (including archived clubs for admins and historical members).
 */
export async function listClubs(signal?: AbortSignal): Promise<Club[]> {
  const items = await collectPages<ClubViewDto>('/api/clubs?scope=all&size=100', { signal })
  return items.map(mapClubDto)
}

/**
 * Loads strictly active (`archived == false`) clubs for the student Club Discovery Directory (US-03 AC2).
 */
export async function listActiveClubs(signal?: AbortSignal): Promise<Club[]> {
  const items = await collectPages<ClubViewDto>('/api/clubs?scope=active&size=100', { signal })
  return items.map(mapClubDto).filter((c) => !c.archived_at)
}

/** Pure helper: search by club name or category, filter by category, optionally include archived. */
export function filterClubs(
  clubs: Club[],
  search: string,
  category: string,
  showArchived = false,
): Club[] {
  const q = search.trim().toLowerCase()
  return clubs.filter(
    (c) =>
      (showArchived || !c.archived_at) &&
      (!category || c.category === category) &&
      (!q || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)),
  )
}

/** Pure discovery helper (US-03): unconditionally excludes archived clubs. */
export function filterActiveClubs(clubs: Club[], search: string, category: string): Club[] {
  return filterClubs(clubs, search, category, false)
}

export function getDiscoveryCategories(activeClubs: Club[]): string[] {
  const set = new Set<string>(OFFICIAL_DEMO_CATEGORIES)
  for (const club of activeClubs) {
    if (!club.archived_at && club.category.trim()) {
      set.add(club.category.trim())
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

export async function joinClub(clubId: string): Promise<void> {
  await apiRequest(`/api/clubs/${encodeURIComponent(clubId)}/join`, { method: 'POST' })
}

export async function leaveClub(clubId: string): Promise<void> {
  await apiRequest(`/api/clubs/${encodeURIComponent(clubId)}/leave`, { method: 'POST' })
}

export async function updateDescription(
  clubId: string,
  short: string,
  description: string,
): Promise<void> {
  await apiRequest(`/api/clubs/${encodeURIComponent(clubId)}/description`, {
    method: 'PUT',
    body: { shortDescription: short, description },
  })
}

export async function fetchLeaders(clubId: string, signal?: AbortSignal): Promise<Person[]> {
  const rows = await apiRequest<PersonDto[]>(
    `/api/clubs/${encodeURIComponent(clubId)}/leaders`,
    { signal },
  )
  return rows.map((r) => ({ user_id: r.id, display_name: r.displayName }))
}

export async function fetchAnnouncements(
  clubId: string,
  signal?: AbortSignal,
): Promise<Announcement[]> {
  const items = await collectPages<NoticeDto>(
    `/api/clubs/${encodeURIComponent(clubId)}/announcements?size=50`,
    { signal },
  )
  return items.map(mapNoticeDto)
}

export async function createAnnouncement(clubId: string, title: string, body: string): Promise<void> {
  await apiRequest(`/api/clubs/${encodeURIComponent(clubId)}/announcements`, {
    method: 'POST',
    body: { title, body },
  })
}

export async function updateAnnouncement(id: string, title: string, body: string): Promise<void> {
  await apiRequest(`/api/announcements/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: { title, body },
  })
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await apiRequest(`/api/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
