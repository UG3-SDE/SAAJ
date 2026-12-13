import { apiRequest, collectPages } from './api'
import {
  mapClubDto,
  mapNoticeDto,
  type Announcement,
  type Club,
  type ClubViewDto,
  type NoticeDto,
  type Person,
} from './clubs'
import { mapGroupDto, type GroupViewDto, type StudyGroup } from './studyGroups'

export interface SystemCounts {
  total_students: number
  active_clubs: number
  archived_clubs: number
  scheduled_study_groups: number
  total_announcements: number
}

interface CountsDto {
  totalStudents: number
  activeClubs: number
  archivedClubs: number
  scheduledStudyGroups: number
  totalAnnouncements: number
}

interface PersonDto {
  id: string
  displayName: string
}

export interface ModerationEntry {
  action: 'HIDE_ANNOUNCEMENT' | 'CANCEL_GROUP' | 'ARCHIVE_GROUP'
  targetId: string
  adminId: string
  reason: string
  recordedAt: string
}

export async function fetchAdminCounts(signal?: AbortSignal): Promise<SystemCounts> {
  const dto = await apiRequest<CountsDto>('/api/admin/counts', { signal })
  return {
    total_students: dto.totalStudents,
    active_clubs: dto.activeClubs,
    archived_clubs: dto.archivedClubs,
    scheduled_study_groups: dto.scheduledStudyGroups,
    total_announcements: dto.totalAnnouncements,
  }
}

export async function fetchAdminStudents(
  search = '',
  signal?: AbortSignal,
): Promise<{ id: string; display_name: string }[]> {
  const items = await collectPages<PersonDto>(
    `/api/admin/students?search=${encodeURIComponent(search)}&size=100`,
    { signal },
  )
  return items.map((p) => ({ id: p.id, display_name: p.displayName }))
}

export async function fetchAdminClubs(signal?: AbortSignal): Promise<Club[]> {
  const items = await collectPages<ClubViewDto>('/api/admin/clubs?size=100', { signal })
  return items.map(mapClubDto)
}

export async function adminCreateClub(params: {
  name: string
  category: string
  shortDescription: string
  description: string
}): Promise<Club> {
  const dto = await apiRequest<ClubViewDto>('/api/admin/clubs', {
    method: 'POST',
    body: params,
  })
  return mapClubDto(dto)
}

export async function adminEditClub(
  clubId: string,
  params: {
    name: string
    category: string
    shortDescription: string
    description: string
  },
): Promise<Club> {
  const dto = await apiRequest<ClubViewDto>(`/api/admin/clubs/${encodeURIComponent(clubId)}`, {
    method: 'PUT',
    body: params,
  })
  return mapClubDto(dto)
}

export async function adminSetClubArchived(clubId: string, archived: boolean): Promise<Club> {
  const action = archived ? 'archive' : 'restore'
  const dto = await apiRequest<ClubViewDto>(
    `/api/admin/clubs/${encodeURIComponent(clubId)}/${action}`,
    { method: 'POST' },
  )
  return mapClubDto(dto)
}

export async function adminAssignLeader(clubId: string, studentId: string): Promise<Person[]> {
  const rows = await apiRequest<PersonDto[]>(
    `/api/admin/clubs/${encodeURIComponent(clubId)}/leaders`,
    {
      method: 'POST',
      body: { studentId },
    },
  )
  return rows.map((r) => ({ user_id: r.id, display_name: r.displayName }))
}

export async function adminRemoveLeader(clubId: string, studentId: string): Promise<void> {
  await apiRequest(
    `/api/admin/clubs/${encodeURIComponent(clubId)}/leaders/${encodeURIComponent(studentId)}`,
    { method: 'DELETE' },
  )
}

export async function fetchAdminAnnouncements(signal?: AbortSignal): Promise<Announcement[]> {
  const items = await collectPages<NoticeDto>('/api/admin/announcements?size=50', { signal })
  return items.map(mapNoticeDto)
}

export async function adminHideAnnouncement(id: string, reason: string): Promise<void> {
  await apiRequest(`/api/admin/announcements/${encodeURIComponent(id)}/hide`, {
    method: 'POST',
    body: { reason },
  })
}

export async function fetchAdminStudyGroups(signal?: AbortSignal): Promise<StudyGroup[]> {
  const items = await collectPages<GroupViewDto>('/api/admin/study-groups?size=50', {
    signal,
  })
  return items.map(mapGroupDto)
}

export async function adminCancelStudyGroup(id: string, reason: string): Promise<StudyGroup> {
  const dto = await apiRequest<GroupViewDto>(
    `/api/admin/study-groups/${encodeURIComponent(id)}/cancel`,
    {
      method: 'POST',
      body: { reason },
    },
  )
  return mapGroupDto(dto)
}

export async function adminArchiveStudyGroup(id: string, reason: string): Promise<StudyGroup> {
  const dto = await apiRequest<GroupViewDto>(
    `/api/admin/study-groups/${encodeURIComponent(id)}/archive`,
    {
      method: 'POST',
      body: { reason },
    },
  )
  return mapGroupDto(dto)
}

export async function fetchModerationLog(signal?: AbortSignal): Promise<ModerationEntry[]> {
  return apiRequest<ModerationEntry[]>('/api/admin/moderation', { signal })
}
