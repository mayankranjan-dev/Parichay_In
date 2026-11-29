import { useCallback, useEffect, useRef, useState } from 'react'
import {
  browserSpeech,
  describeError,
  type SpeechProvider,
  type VoiceSession,
} from './provider'
import type { VoiceState } from '../types'

export function useVoice(
  text: string,
  setText: (value: string) => void,
  language: string,
  provider: SpeechProvider = browserSpeech,
  onCaptured?: (value: string) => void,
) {
  const [state, setState] = useState<VoiceState>('idle')
  const [error, setError] = useState('')
  const session = useRef<VoiceSession | null>(null)
  const generation = useRef(0)
  const original = useRef('')
  const timer = useRef(0)
  const release = useCallback(() => {
    generation.current++
    clearTimeout(timer.current)
    session.current?.cancel()
    session.current = null
  }, [])
  useEffect(
    () => () => {
      release()
      window.speechSynthesis?.cancel()
    },
    [release],
  )
  function fail(code: string) {
    release()
    setError(describeError(code))
    setState('error')
  }
  function start() {
    if (session.current) return
    window.dispatchEvent(new Event('parichay:recording'))
    window.speechSynthesis?.cancel()
    const token = ++generation.current
    original.current = text
    let captured = ''
    setState('starting')
    setError('')
    try {
      session.current = provider.start(language, {
        listening() {
          if (token !== generation.current) return
          clearTimeout(timer.current)
          setState('listening')
        },
        result(value) {
          if (token !== generation.current) return
          captured = value
          setText(
            onCaptured
              ? value
              : [original.current.trim(), value].filter(Boolean).join(' '),
          )
        },
        processing() {
          if (token === generation.current) setState('processing')
        },
        error(code) {
          if (token === generation.current) fail(code)
        },
        end() {
          if (token !== generation.current) return
          if (!captured) {
            fail('no-speech')
            return
          }
          release()
          setState('success')
          onCaptured?.(captured)
        },
      })
      timer.current = window.setTimeout(() => fail('timeout'), 18000)
    } catch (err) {
      const code =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'not-allowed'
          : err instanceof Error
            ? err.message
            : 'unavailable'
      fail(code)
    }
  }
  function stop() {
    setState('processing')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => fail('timeout'), 22000)
    try {
      session.current?.stop()
    } catch {
      fail('aborted')
    }
  }
  function cancel() {
    release()
    setText(original.current)
    setState('idle')
  }
  function speak(message: string, locale = 'en-IN') {
    if (session.current || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.lang = locale
    window.speechSynthesis.speak(utterance)
  }
  return {
    state,
    error,
    start,
    stop,
    cancel,
    speak,
    active: ['starting', 'listening', 'processing'].includes(state),
  }
}
