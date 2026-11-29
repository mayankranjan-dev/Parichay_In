import { useEffect, useRef, useState } from 'react'

export function Playback({
  text,
  language,
  cloud,
  disabled,
}: {
  text: string
  language: string
  cloud: boolean
  disabled: boolean
}) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const player = useRef<HTMLAudioElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Audio is invalid when its source or language changes.
  useEffect(() => {
    setUrl('')
    setError('')
    setBusy(false)
    return () => {
      pending.current?.abort()
      window.speechSynthesis?.cancel()
    }
  }, [text, language, cloud])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  useEffect(() => {
    if (disabled) {
      pending.current?.abort()
      player.current?.pause()
      setBusy(false)
    }
  }, [disabled])
  async function speak() {
    if (!cloud) {
      const message = new SpeechSynthesisUtterance(text)
      message.lang = language
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(message)
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/speech/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(20000),
        ]),
      })
      if (!response.ok)
        throw new Error(
          'Sarvam playback failed. Try again or use device playback.',
        )
      const audio = await response.blob()
      if (!controller.signal.aborted) setUrl(URL.createObjectURL(audio))
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Playback failed.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <div className="task-tools">
      {(cloud || window.speechSynthesis) && (
        <button
          type="button"
          disabled={
            disabled || busy || !text.trim() || (cloud && text.length > 500)
          }
          onClick={speak}
        >
          {busy
            ? 'Preparing audio…'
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
        <audio ref={player} controls src={url} aria-label="Spoken response">
          <track kind="captions" />
        </audio>
      )}
      {window.speechSynthesis && (
        <button
          type="button"
          onClick={() => {
            window.speechSynthesis.cancel()
            player.current?.pause()
          }}
        >
          Stop playback
        </button>
      )}
    </div>
  )
}
