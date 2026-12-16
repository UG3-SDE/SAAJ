import { useEffect, useState } from 'react'
import { apiRequest, extractErrorMessage } from './api'

const endpoint = '/api/auth/verification'

interface Verification {
  step: 'EMAIL' | 'CODE' | 'REGISTER' | 'EXISTING' | 'LOGIN'
  maskedEmail: string
  flowId: string
  resendSeconds: number
  expiresSeconds: number
}

const initial: Verification = {
  step: 'EMAIL', maskedEmail: '', flowId: '', resendSeconds: 0, expiresSeconds: 0,
}

/** Resume from the HTTP-only session. Neither codes nor credentials go into browser storage. */
export function useEmailVerification() {
  const [stage, setStage] = useState<Verification | null>(null)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [elapsed, setElapsed] = useState(0)

  function show(current: Verification) {
    setElapsed(0)
    setStage(current)
  }

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    apiRequest<Verification>(endpoint, { signal })
      .then((current) => {
        if (!signal.aborted) show(current)
      })
      .catch((error) => {
        if (!signal.aborted) {
          setLoadError(extractErrorMessage(error, 'Unable to load your verification.'))
        }
      })
    return () => controller.abort()
  }, [reload])

  // Derive elapsed time from the clock so backgrounded tabs catch up when reopened.
  const timed = stage && stage.step !== 'EMAIL' && stage.step !== 'LOGIN'
  const expires = timed ? Math.max(0, stage.expiresSeconds - elapsed) : 0
  const resend = stage?.step === 'CODE' ? Math.max(0, stage.resendSeconds - elapsed) : 0
  useEffect(() => {
    if (!timed) return
    const start = Date.now()
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - start) / 1000)
      setElapsed(seconds)
      if (seconds >= Math.max(stage.expiresSeconds, stage.resendSeconds)) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [stage, timed])

  function retry() {
    setLoadError('')
    setStage(null)
    setReload((n) => n + 1)
  }

  async function submit(action: 'request' | 'verify' | 'resend', body: object) {
    const current = await apiRequest<Verification>(endpoint + '/' + action, {
      method: 'POST',
      body,
      suppressUnauthorizedEvent: true,
    })
    show(current)
  }

  return {
    stage, loadError, retry, submit, expires, resend,
    timedOut: timed && expires === 0,
    changeEmail: () => show(initial),
  }
}
