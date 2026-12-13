import { useCallback, useEffect, useState } from 'react'
import { listStudyGroups, type StudyGroup } from './studyGroups'

export function useStudyGroups() {
  const [groups, setGroups] = useState<StudyGroup[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    const controller = new AbortController()
    setError('')
    listStudyGroups(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setGroups(items)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError('Could not load study groups. Check your connection.')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])
  return { groups, error, reload: () => { load() } }
}
