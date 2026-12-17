import { z } from 'zod'
import { baghdadInputToIso } from './time'

/**
 * Server-aligned validation limits matching Spring Boot JPA domain models:
 * - User.MAX_DISPLAY_NAME_LENGTH = 50
 * - Student.MAX_DEPARTMENT_LENGTH = 100, MAX_STUDY_YEAR = 6, MAX_LIST_SIZE = 20, MAX_LIST_ITEM_LENGTH = 50
 * - Club.MAX_SHORT_DESCRIPTION_LENGTH = 160, MAX_DESCRIPTION_LENGTH = 500
 * - AuthenticationService password length = 8–128 UTF-16 code units
 */
export const MAX_DISPLAY_NAME_LENGTH = 50
export const MAX_DEPARTMENT_LENGTH = 100
export const MAX_STUDY_YEAR = 6
export const MAX_COURSES = 20
export const MAX_COURSE_LENGTH = 50
export const MAX_INTERESTS = 20
export const MAX_INTEREST_LENGTH = 50
export const MAX_CLUB_SHORT_DESCRIPTION_LENGTH = 160
export const MAX_CLUB_DESCRIPTION_LENGTH = 500

/** Trims surrounding whitespace and collapses internal runs of whitespace to a single space. */
export function normalizeEntry(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function hasCaseInsensitiveDuplicate(items: string[], candidate: string): boolean {
  const target = normalizeEntry(candidate).toLowerCase()
  return items.some((item) => normalizeEntry(item).toLowerCase() === target)
}

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')

export const universityEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email address is too long')
  .email('Enter a valid email address')
  .endsWith('@ukh.edu.krd', 'Use your UKH email address ending in @ukh.edu.krd')

export const registerSchema = z.object({
  displayName: z
    .string()
    .transform(normalizeEntry)
    .pipe(
      z
        .string()
        .min(1, 'Enter a display name')
        .max(MAX_DISPLAY_NAME_LENGTH, `Max ${MAX_DISPLAY_NAME_LENGTH} characters`),
    ),
  password: passwordSchema,
})

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})

export const courseEntrySchema = z
  .string()
  .transform(normalizeEntry)
  .pipe(
    z
      .string()
      .min(1, 'Enter a course name')
      .max(MAX_COURSE_LENGTH, `Course name must be ${MAX_COURSE_LENGTH} characters or fewer`),
  )

export const interestEntrySchema = z
  .string()
  .transform(normalizeEntry)
  .pipe(
    z
      .string()
      .min(1, 'Enter an interest')
      .max(MAX_INTEREST_LENGTH, `Interest must be ${MAX_INTEREST_LENGTH} characters or fewer`),
  )

export const profileSchema = z.object({
  displayName: z
    .string()
    .transform(normalizeEntry)
    .pipe(
      z
        .string()
        .min(1, 'Enter a display name')
        .max(MAX_DISPLAY_NAME_LENGTH, `Max ${MAX_DISPLAY_NAME_LENGTH} characters`),
    ),
  department: z
    .string()
    .transform(normalizeEntry)
    .pipe(
      z
        .string()
        .min(1, 'Choose a valid department')
        .max(MAX_DEPARTMENT_LENGTH, `Max ${MAX_DEPARTMENT_LENGTH} characters`),
    ),
  yearOfStudy: z
    .number()
    .int()
    .min(1, `Choose a year from 1 to ${MAX_STUDY_YEAR}`)
    .max(MAX_STUDY_YEAR, `Choose a year from 1 to ${MAX_STUDY_YEAR}`),
  courses: z
    .array(courseEntrySchema)
    .max(MAX_COURSES, `You can add at most ${MAX_COURSES} courses`)
    .default([])
    .refine(
      (items) => new Set(items.map((i) => i.toLowerCase())).size === items.length,
      'Duplicate courses are not allowed',
    ),
  interests: z
    .array(interestEntrySchema)
    .max(MAX_INTERESTS, `You can add at most ${MAX_INTERESTS} interests`)
    .default([])
    .refine(
      (items) => new Set(items.map((i) => i.toLowerCase())).size === items.length,
      'Duplicate interests are not allowed',
    ),
})

export type ProfileInput = z.infer<typeof profileSchema>

export const announcementSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Max 120 characters'),
  body: z.string().trim().min(1, 'Enter the announcement text').max(5000, 'Max 5000 characters'),
})

export const clubDescriptionSchema = z.object({
  short: z
    .string()
    .trim()
    .max(MAX_CLUB_SHORT_DESCRIPTION_LENGTH, `Max ${MAX_CLUB_SHORT_DESCRIPTION_LENGTH} characters`),
  description: z
    .string()
    .trim()
    .min(1, 'Enter a club description')
    .max(MAX_CLUB_DESCRIPTION_LENGTH, `Max ${MAX_CLUB_DESCRIPTION_LENGTH} characters`),
})

export const studyGroupSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120, 'Max 120 characters'),
  topic: z.string().trim().min(1, 'Enter a course or topic').max(80, 'Max 80 characters'),
  description: z.string().trim().max(2000, 'Max 2000 characters'),
  meetingAt: z.string().refine((val) => {
    if (!val || !val.trim()) return false
    const iso = baghdadInputToIso(val)
    const d = new Date(iso)
    return !Number.isNaN(d.getTime()) && d.getTime() > Date.now()
  }, 'Meeting time must be in the future'),
  location: z.string().trim().min(1, 'Enter meeting location or room').max(120, 'Max 120 characters'),
  capacity: z.coerce.number().int().min(2, 'Capacity must be at least 2').max(100, 'Capacity cannot exceed 100'),
  clubId: z.string().nullable().optional(),
})

export type StudyGroupInput = z.infer<typeof studyGroupSchema>
