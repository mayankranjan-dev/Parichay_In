import { Waveform } from './Waveform'
import { useState } from 'react'
import { post } from '../plans/api'
import { useVoice } from '../voice/useVoice'
export function Translation({ available }: { available: boolean }) {
  const [side, setSide] = useState<'English' | 'Hindi'>('English')
  const [turns, setTurns] = useState({
    English: { source: '', translated: '' },
    Hindi: { source: '', translated: '' },
  })
  const { source, translated } = turns[side]
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const target = side === 'English' ? 'Hindi' : 'English'
  const voice = useVoice(
    source,
    change,
    side === 'English' ? 'en-IN' : 'hi-IN',
  )
  function change(text: string) {
    setTurns((current) => ({
      ...current,
      [side]: { source: text, translated: '' },
    }))
    setError('')
  }
  function setTranslated(text: string) {
    setTurns((current) => ({
      ...current,
      [side]: { ...current[side], translated: text },
    }))
  }
  function replay(text: string, lang: string) {
    voice.speak(text, lang === 'English' ? 'en-IN' : 'hi-IN')
  }
  return (
    <section className="content-card translate-pane">
      <h2>Two-way translation</h2>
      {!available ? (
        <p>
          Translation is unavailable until a language provider is configured.
          Set OPENAI_API_KEY and PARICHAY_MODEL on the server to enable it.
        </p>
      ) : (
        <>
          <div className="conversation-wave">
            <Waveform state={voice.state} />
          </div>
          <label>
            Speaker
            <select
              value={side}
              disabled={busy || voice.active}
              onChange={(e) => {
                setSide(e.target.value as typeof side)
                setError('')
              }}
            >
              <option value="English">Speaker 1 · English</option>
              <option value="Hindi">Speaker 2 · Hindi</option>
            </select>
          </label>
          <label>
            {side} original
            <textarea
              maxLength={12000}
              value={source}
              readOnly={busy || voice.active}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <div className="task-tools">
            <button
              type="button"
              disabled={
                busy ||
                voice.state === 'processing' ||
                voice.state === 'starting'
              }
              onClick={voice.state === 'listening' ? voice.stop : voice.start}
            >
              {voice.state === 'listening'
                ? 'Finish dictation'
                : 'Dictate ' + side}
            </button>
            {voice.active && (
              <button type="button" onClick={voice.cancel}>
                Cancel
              </button>
            )}
            {window.speechSynthesis && (
              <button
                type="button"
                disabled={!source || voice.active}
                onClick={() => replay(source, side)}
              >
                Replay original
              </button>
            )}
          </div>
          <button
            type="button"
            className="button primary"
            disabled={busy || voice.active || !source.trim()}
            onClick={async () => {
              setBusy(true)
              setError('')
              try {
                const data = await post<{ text: string }>('translate', {
                  text: source,
                  target,
                })
                setTranslated(data.text)
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Translation failed.')
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Translating…' : 'Translate to ' + target}
          </button>
          {translated && (
            <>
              <label>
                {target} translation
                <textarea
                  value={translated}
                  readOnly={busy}
                  onChange={(e) => setTranslated(e.target.value)}
                />
              </label>
              {window.speechSynthesis && (
                <button
                  type="button"
                  className="text-button"
                  disabled={voice.active}
                  onClick={() => replay(translated, target)}
                >
                  Replay translation
                </button>
              )}
            </>
          )}
          {(voice.error || error) && <p role="alert">{voice.error || error}</p>}
        </>
      )}
    </section>
  )
}
