import { useCallback, useEffect, useRef, useState } from 'react'
import { post } from '../plans/api'

export function Playback({
  text,
  language,
  cloud,
  disabled,
  compact = false,
  translateFrom,
}: {
  text: string
  language: string
  cloud: boolean
  disabled: boolean
  compact?: boolean
  translateFrom?: string
}) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const player = useRef<HTMLAudioElement>(null)
  const [played, setPlayed] = useState(false)
  const autoPlay = useRef(false)

  const stop = useCallback(() => {
    pending.current?.abort()
    pending.current = null
    autoPlay.current = false
    window.speechSynthesis?.cancel()
    player.current?.pause()
    setBusy(false)
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: Audio is invalid when its source or language changes.
  useEffect(() => {
    setUrl('')
    setError('')
    setBusy(false)
    setPlayed(false)
    return () => {
      pending.current?.abort()
      pending.current = null
      autoPlay.current = false
      window.speechSynthesis?.cancel()
    }
  }, [text, language, cloud, translateFrom])
  useEffect(() => {
    window.addEventListener('parichay:recording', stop)
    return () => window.removeEventListener('parichay:recording', stop)
  }, [stop])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  useEffect(() => {
    if (disabled) stop()
  }, [disabled, stop])
  async function speak() {
    if (pending.current || disabled) return
    if (compact && url && player.current) {
      player.current.currentTime = 0
      await player.current
        .play()
        .catch(() => setError('Use the audio player to replay this response.'))
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setError('')
    setBusy(true)
    let spoken = text
    let locale = translateFrom || language
    try {
      if (translateFrom) {
        const result = await post<{ text: string }>(
          'speech/translate',
          { text, source: translateFrom, target: language },
          controller.signal,
        )
        spoken = result.text
        locale = language
      }
      if (controller.signal.aborted) return
      if (cloud) {
        const response = await fetch('/api/speech/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: spoken, language: locale }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(20000),
          ]),
        })
        if (!response.ok) throw new Error('Sarvam playback is unavailable.')
        const audio = await response.blob()
        if (!controller.signal.aborted) {
          autoPlay.current = compact
          setUrl(URL.createObjectURL(audio))
        }
      } else {
        devicePlayback(spoken, locale)
      }
      setPlayed(true)
    } catch (cause) {
      if (!controller.signal.aborted) {
        if (compact && window.speechSynthesis) {
          devicePlayback(spoken, locale)
          setPlayed(true)
        } else {
          setError(cause instanceof Error ? cause.message : 'Playback failed.')
        }
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }
  function devicePlayback(message: string, locale: string) {
    if (!window.speechSynthesis)
      throw new Error('Device playback is unavailable.')
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.lang = locale
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  }
  return (
    <div className="task-tools">
      {(cloud || window.speechSynthesis) && (
        <button
          type="button"
          disabled={
            disabled || busy || !text.trim() || (cloud && text.length > 500)
          }
          onClick={() => void speak()}
        >
          {busy
            ? 'Preparing audio…'
            : compact
              ? played
                ? 'Replay response'
                : 'Read response aloud'
              : cloud
                ? 'Prepare Sarvam audio'
                : 'Read aloud on device'}
        </button>
      )}
      {cloud && text.length > 500 && (
        <small>Shorten this turn to 500 characters for Sarvam playback.</small>
      )}
      {error && <p role="alert">{error}</p>}
      {url && !disabled && (
        <audio
          ref={player}
          controls
          src={url}
          aria-label="Spoken response"
          onCanPlay={
            compact
              ? (event) => {
                  const audio = event.currentTarget
                  if (!autoPlay.current) return
                  autoPlay.current = false
                  void audio.play().catch(() => {})
                }
              : undefined
          }
        >
          <track kind="captions" />
        </audio>
      )}
      {(window.speechSynthesis || cloud) && (!compact || played || busy) && (
        <button type="button" onClick={stop}>
          Stop playback
        </button>
      )}
    </div>
  )
}
