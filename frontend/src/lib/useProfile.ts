import { useCallback, useEffect, useState } from 'react'
import {
  fetchDepartments,
  fetchMyProfile,
  fetchProfile,
  isValidProfileId,
  type MyProfile,
  type StudentProfile,
} from './profile'

export function useMyProfile(id: string) {
  const [profile, setProfile] = useState<MyProfile | null>(null)
  const [departments, setDepartments] = useState<string[]>([])
  const [loading, setLoading] = useState(Boolean(id))
  const [error, setError] = useState('')

  const load = useCallback(() => {
    if (!id) {
      setProfile(null)
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError('')
    Promise.all([fetchMyProfile(controller.signal), fetchDepartments()])
      .then(([p, d]) => {
        if (controller.signal.aborted) return
        setProfile(p)
        if (p.department_name && !d.includes(p.department_name)) {
          setDepartments([p.department_name, ...d])
        } else {
          setDepartments(d)
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Could not load your profile. Check your connection and try again.')
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [id])

  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])

  return { profile, departments, loading, error, reload: () => { load() } }
}

export function useStudentProfile(id: string | undefined) {
  const [profile, setProfile] = useState<StudentProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [invalidId, setInvalidId] = useState(false)

  const load = useCallback(() => {
    if (!isValidProfileId(id)) {
      setProfile(null)
      setInvalidId(true)
      setError('')
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setInvalidId(false)
    setLoading(true)
    setError('')
    fetchProfile(id, controller.signal)
      .then((p) => {
        if (!controller.signal.aborted) {
          setProfile(p)
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Could not load this student profile. Check your connection and try again.')
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [id])

  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])

  return { profile, loading, error, invalidId, reload: () => { load() } }
}
