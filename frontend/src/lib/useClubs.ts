import { useCallback, useEffect, useState } from 'react'
import {
  filterActiveClubs,
  filterClubs,
  getDiscoveryCategories,
  listActiveClubs,
  listClubs,
  type Club,
} from './clubs'

/** Loads all clubs visible to the caller (including historical archived clubs for members/admins). */
export function useClubs() {
  const [clubs, setClubs] = useState<Club[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    const controller = new AbortController()
    setError('')
    listClubs(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setClubs(items)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Could not load clubs. Check your connection and try again.')
      })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])
  return { clubs, error, reload: () => { load() } }
}

/** Loads strictly active clubs for the student Club Discovery Directory (US-03). */
export function useActiveClubs() {
  const [clubs, setClubs] = useState<Club[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    const controller = new AbortController()
    setError('')
    listActiveClubs(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setClubs(items)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Could not load clubs. Check your connection and try again.')
      })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])
  return { clubs, error, reload: () => { load() } }
}

export { filterClubs, filterActiveClubs, getDiscoveryCategories }
