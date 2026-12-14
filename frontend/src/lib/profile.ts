import { ApiError, apiRequest, extractErrorMessage } from './api'
import type { ProfileInput } from './schemas'

export { useMyProfile, useStudentProfile } from './useProfile'

export const DEMO_DEPARTMENTS = [
  'Undeclared',
  'Computer Science',
  'Engineering',
  'Medicine',
  'Business',
  'Science',
  'International Studies',
] as const

export interface StudentProfile {
  id: string
  display_name: string
  department_name: string | null
  year_of_study: number | null
  courses: string[]
  interests: string[]
}

export interface MyProfile extends StudentProfile {
  email: string
}

interface PublicProfileResponse {
  id: string
  displayName: string
  department: string
  yearOfStudy: number
  courses: string[]
  interests: string[]
}

interface PrivateProfileResponse {
  profile: PublicProfileResponse
  email: string
}

const POSITIVE_LONG_RE = /^[1-9]\d{0,18}$/

export function isValidProfileId(id: string | undefined | null): id is string {
  return Boolean(id && POSITIVE_LONG_RE.test(id))
}

function mapPublicProfile(dto: PublicProfileResponse): StudentProfile {
  return {
    id: dto.id,
    display_name: dto.displayName,
    department_name: dto.department || null,
    year_of_study: dto.yearOfStudy ?? null,
    courses: [...(dto.courses ?? [])],
    interests: [...(dto.interests ?? [])],
  }
}

export async function fetchMyProfile(signal?: AbortSignal): Promise<MyProfile> {
  const res = await apiRequest<PrivateProfileResponse>('/api/profiles/me', { signal })
  return {
    ...mapPublicProfile(res.profile),
    email: res.email,
  }
}

/**
 * Loads permitted peer student profile fields from `/api/profiles/{id}`.
 * Private account email and credentials are never returned by the backend.
 */
export async function fetchProfile(
  id: string,
  signal?: AbortSignal,
): Promise<StudentProfile | null> {
  if (!isValidProfileId(id)) return null
  try {
    const res = await apiRequest<PublicProfileResponse>(`/api/profiles/${encodeURIComponent(id)}`, {
      signal,
    })
    return mapPublicProfile(res)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null
    }
    throw err
  }
}

export async function fetchDepartments(): Promise<string[]> {
  return [...DEMO_DEPARTMENTS]
}

/**
 * Atomically updates the signed-in student's profile, courses, and interests via `PUT /api/profiles/me`.
 */
export async function saveMyProfile(input: ProfileInput): Promise<StudentProfile> {
  try {
    const updated = await apiRequest<PublicProfileResponse>('/api/profiles/me', {
      method: 'PUT',
      body: {
        displayName: input.displayName,
        department: input.department,
        yearOfStudy: input.yearOfStudy,
        courses: input.courses,
        interests: input.interests,
      },
    })
    return mapPublicProfile(updated)
  } catch (err) {
    throw new Error(
      extractErrorMessage(err, 'Could not save your profile. Please check your connection and try again.'),
    )
  }
}
