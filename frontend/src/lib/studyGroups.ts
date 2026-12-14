import { ApiError, apiRequest, collectPages } from './api'
import { mapClubDto, mapNoticeDto, type Club, type ClubViewDto, type DashboardAnnouncement, type NoticeDto, type Person } from './clubs'
import { baghdadInputToIso } from './time'

export type DerivedStatus = 'available' | 'full' | 'past' | 'cancelled' | 'archived'

export interface StudyGroup {
  id: string
  title: string
  topic: string
  description: string
  meeting_at: string
  location: string
  capacity: number
  organizer_id: string
  organizer_name: string
  club_id: string | null
  club_name: string | null
  status: 'scheduled' | 'cancelled' | 'archived'
  raw_status?: string
  member_count: number
  is_member: boolean
  is_organizer: boolean
}

export interface GroupViewDto {
  id: string
  title: string
  topic: string
  description: string
  meetingAt: string
  location: string
  capacity: number
  organizerId: string
  organizerName: string
  clubId: string | null
  clubName: string | null
  status: string
  memberCount: number
  member: boolean
  organizer: boolean
}

interface PersonDto {
  id: string
  displayName: string
}

interface DashboardDto {
  joinedClubs: ClubViewDto[]
  upcomingGroups: GroupViewDto[]
  recentAnnouncements: NoticeDto[]
}

export interface GroupFilters {
  search?: string
  topic?: string
  clubId?: string
  availability?: 'all' | 'available' | 'full' | 'past' | 'cancelled'
  tab?: 'upcoming' | 'past' | 'cancelled'
}

export function mapGroupDto(dto: GroupViewDto): StudyGroup {
  const lifecycle: Record<string, StudyGroup['status']> = { OPEN: 'scheduled', CANCELLED: 'cancelled', ARCHIVED: 'archived' }
  return {
    id: dto.id,
    title: dto.title,
    topic: dto.topic,
    description: dto.description ?? '',
    meeting_at: dto.meetingAt,
    location: dto.location,
    capacity: dto.capacity,
    organizer_id: dto.organizerId,
    organizer_name: dto.organizerName,
    club_id: dto.clubId,
    club_name: dto.clubName,
    status: lifecycle[dto.status] ?? 'archived',
    raw_status: dto.status,
    member_count: dto.memberCount,
    is_member: dto.member,
    is_organizer: dto.organizer,
  }
}

/** Pure helper to derive lifecycle status without contradictory stored states */
export function deriveGroupStatus(group: {
  status: string
  meeting_at: string
  member_count: number
  capacity: number
}): DerivedStatus {
  if (group.status.toLowerCase() === 'archived') return 'archived'
  if (group.status === 'cancelled' || group.status === 'CANCELLED') return 'cancelled'
  if (new Date(group.meeting_at).getTime() < Date.now()) return 'past'
  if (group.member_count >= group.capacity) return 'full'
  return 'available'
}

/** Pure helper for search and filtering */
export function filterStudyGroups(groups: StudyGroup[], filters: GroupFilters): StudyGroup[] {
  const q = (filters.search || '').trim().toLowerCase()
  const tab = filters.tab || 'upcoming'

  return groups.filter((g) => {
    const derived = deriveGroupStatus(g)

    if (derived === 'archived') return false
    if (tab === 'upcoming' && (derived === 'past' || derived === 'cancelled')) return false
    if (tab === 'past' && derived !== 'past') return false
    if (tab === 'cancelled' && derived !== 'cancelled') return false

    if (filters.topic && g.topic !== filters.topic) return false

    if (filters.clubId) {
      if (filters.clubId === 'independent' && g.club_id !== null) return false
      if (filters.clubId !== 'independent' && g.club_id !== filters.clubId) return false
    }

    if (filters.availability && filters.availability !== 'all') {
      if (derived !== filters.availability) return false
    }

    if (q) {
      const matchTitle = g.title.toLowerCase().includes(q)
      const matchTopic = g.topic.toLowerCase().includes(q)
      const matchLocation = g.location.toLowerCase().includes(q)
      if (!matchTitle && !matchTopic && !matchLocation) return false
    }

    return true
  })
}

export async function listStudyGroups(signal?: AbortSignal): Promise<StudyGroup[]> {
  const items = await collectPages<GroupViewDto>('/api/study-groups?size=100', { signal })
  return items.map(mapGroupDto)
}

/** Fetches only study groups joined or organized by the authenticated student. */
export async function listMyStudyGroups(signal?: AbortSignal): Promise<StudyGroup[]> {
  const items = await collectPages<GroupViewDto>('/api/study-groups?scope=mine&size=100', { signal })
  return items.map(mapGroupDto)
}

/** Bounded single-page server-side search for study groups (used by Quick Search). */
export async function searchStudyGroups(
  search: string,
  limit = 8,
  signal?: AbortSignal,
): Promise<StudyGroup[]> {
  const params = new URLSearchParams({
    search: search.trim(),
    size: String(Math.max(1, Math.min(limit, 50))),
    page: '0',
  })
  const page = await apiRequest<{ items: GroupViewDto[] }>(`/api/study-groups?${params.toString()}`, {
    signal,
  })
  return (page.items ?? []).map(mapGroupDto)
}

export async function getStudyGroup(id: string, signal?: AbortSignal): Promise<StudyGroup | null> {
  if (!/^[1-9]\d{0,18}$/.test(id)) return null
  try {
    const dto = await apiRequest<GroupViewDto>(`/api/study-groups/${encodeURIComponent(id)}`, { signal })
    return mapGroupDto(dto)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null
    }
    throw err
  }
}

export async function fetchGroupParticipants(
  groupId: string,
  signal?: AbortSignal,
): Promise<Person[]> {
  const items = await collectPages<PersonDto>(
    `/api/study-groups/${encodeURIComponent(groupId)}/participants?size=100`,
    { signal },
  )
  return items.map((r) => ({
    user_id: r.id,
    display_name: r.displayName,
  }))
}

export async function createStudyGroup(params: {
  title: string
  topic: string
  description?: string
  meetingAt: string
  location: string
  capacity: number
  clubId?: string | null
}): Promise<string> {
  const created = await apiRequest<GroupViewDto>('/api/study-groups', {
    method: 'POST',
    body: {
      title: params.title,
      topic: params.topic,
      description: params.description ?? '',
      meetingAt: baghdadInputToIso(params.meetingAt),
      location: params.location,
      capacity: params.capacity,
      clubId: params.clubId || null,
    },
  })
  return created.id
}

export async function updateStudyGroupDetails(params: {
  groupId: string
  title: string
  topic: string
  description?: string
  meetingAt: string
  location: string
  capacity: number
}): Promise<void> {
  await apiRequest<GroupViewDto>(`/api/study-groups/${encodeURIComponent(params.groupId)}`, {
    method: 'PUT',
    body: {
      title: params.title,
      topic: params.topic,
      description: params.description ?? '',
      meetingAt: baghdadInputToIso(params.meetingAt),
      location: params.location,
      capacity: params.capacity,
    },
  })
}

export async function joinStudyGroup(groupId: string): Promise<void> {
  await apiRequest(`/api/study-groups/${encodeURIComponent(groupId)}/join`, { method: 'POST' })
}

export async function leaveStudyGroup(groupId: string): Promise<void> {
  await apiRequest(`/api/study-groups/${encodeURIComponent(groupId)}/leave`, { method: 'POST' })
}

export async function cancelStudyGroup(groupId: string): Promise<void> {
  await apiRequest(`/api/study-groups/${encodeURIComponent(groupId)}/cancel`, { method: 'POST' })
}

export async function removeStudyGroupMember(groupId: string, userId: string): Promise<void> {
  await apiRequest(
    `/api/study-groups/${encodeURIComponent(groupId)}/participants/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  )
}

export async function fetchStudentDashboard(
  announcementLimit = 4,
  signal?: AbortSignal,
): Promise<{
  clubs: Club[]
  upcomingGroups: StudyGroup[]
  announcements: DashboardAnnouncement[]
}> {
  const dto = await apiRequest<DashboardDto>(
    `/api/dashboard?announcementLimit=${encodeURIComponent(String(announcementLimit))}`,
    { signal },
  )
  return {
    clubs: dto.joinedClubs.map(mapClubDto),
    upcomingGroups: dto.upcomingGroups.map(mapGroupDto),
    announcements: dto.recentAnnouncements.map((n) => {
      const mapped = mapNoticeDto(n)
      return {
        id: mapped.id,
        club_id: n.clubId,
        club_name: n.clubName,
        author_id: mapped.author_id,
        author_name: mapped.author_name ?? 'Club Leader',
        title: mapped.title,
        body: mapped.body,
        created_at: mapped.created_at,
      }
    }),
  }
}
