import { useState } from 'react'
import { post } from '../plans/api'
import { useVoice } from '../voice/useVoice'
import { browserSpeech } from '../voice/provider'
import { sarvamSpeech } from '../voice/sarvam'
import { languages, type SpeechCapabilities } from '../voice/capabilities'
import { Playback } from '../voice/Playback'
import { Waveform } from './Waveform'

export function Translation({
  capabilities,
  available,
}: {
  capabilities: SpeechCapabilities
  available: boolean
}) {
  const [left, setLeft] = useState('en-IN')
  const [right, setRight] = useState('hi-IN')
  const [side, setSide] = useState(0)
  const [drafts, setDrafts] = useState([
    { source: '', result: '' },
    { source: '', result: '' },
  ])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [devicePlayback, setDevicePlayback] = useState(false)
  const [deviceDictation, setDeviceDictation] = useState(false)
  const sourceLanguage = side === 0 ? left : right
  const target = side === 0 ? right : left
  const current = drafts[side]
  function setDraft(update: Partial<typeof current>) {
    setDrafts((values) =>
      values.map((draft, index) =>
        index === side ? { ...draft, ...update } : draft,
      ),
    )
  }
  const voice = useVoice(
    current.source,
    (text) => setDraft({ source: text, result: '' }),
    sourceLanguage,
    capabilities.sarvam && !deviceDictation ? sarvamSpeech : browserSpeech,
  )
  function changeLanguage(index: number, value: string) {
    if (index === 0) setLeft(value)
    else setRight(value)
    setDrafts((values) => values.map((draft) => ({ ...draft, result: '' })))
  }
  async function translate() {
    setBusy(true)
    setError('')
    try {
      const data = capabilities.sarvam
        ? await post<{ text: string }>('speech/translate', {
            text: current.source,
            source: sourceLanguage,
            target,
          })
        : await post<{ text: string }>('translate', {
            text: current.source,
            target: target === 'en-IN' ? 'English' : 'Hindi',
          })
      setDraft({ result: data.text })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Translation failed.')
    } finally {
      setBusy(false)
    }
  }
  if (!capabilities.sarvam && !available)
    return (
      <section className="content-card">
        <h2>Two-way translation</h2>
        <p>
          Translation is unavailable. Configure a server-side Sarvam key to use
          multilingual Talk.
        </p>
      </section>
    )
  return (
    <section className="content-card translate-pane">
      <h2>Two-way translation</h2>
      <div className="speaker-controls">
        {[left, right].map((value, index) => (
          <div key={index === 0 ? 'speaker-1' : 'speaker-2'}>
            <label>
              Speaker {index + 1} language
              <select
                value={value}
                disabled={busy || voice.active}
                onChange={(event) => changeLanguage(index, event.target.value)}
              >
                {languages
                  .filter((lang) =>
                    capabilities.sarvam
                      ? capabilities.translation.includes(lang.code)
                      : ['en-IN', 'hi-IN'].includes(lang.code),
                  )
                  .map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              className="button secondary"
              aria-pressed={side === index}
              disabled={busy || voice.active}
              onClick={() => {
                setError('')
                setSide(index)
              }}
            >
              Speaker {index + 1}
            </button>
          </div>
        ))}
      </div>
      <div className="conversation-wave">
        <Waveform state={voice.state} />
      </div>
      {capabilities.sarvam && (
        <label>
          <input
            type="checkbox"
            checked={deviceDictation}
            disabled={voice.active}
            onChange={(event) => setDeviceDictation(event.target.checked)}
          />{' '}
          Use browser dictation
        </label>
      )}
      <div className="task-tools">
        <button
          type="button"
          disabled={busy || ['starting', 'processing'].includes(voice.state)}
          onClick={voice.state === 'listening' ? voice.stop : voice.start}
        >
          {voice.state === 'listening'
            ? 'Finish dictation'
            : `Dictate for speaker ${side + 1}`}
        </button>
        {voice.active && (
          <button type="button" onClick={voice.cancel}>
            Cancel
          </button>
        )}
      </div>
      <p role="status">
        {voice.state === 'listening'
          ? 'Listening…'
          : voice.state === 'processing'
            ? 'Transcribing…'
            : busy
              ? 'Translating…'
              : ''}
      </p>
      <label>
        Original transcript
        <textarea
          value={current.source}
          maxLength={2000}
          readOnly={voice.active || busy}
          onChange={(event) =>
            setDraft({ source: event.target.value, result: '' })
          }
        />
      </label>
      <button
        type="button"
        className="button primary"
        disabled={
          busy || voice.active || !current.source.trim() || left === right
        }
        onClick={() => void translate()}
      >
        Translate
      </button>
      {left === right && <p>Choose two different languages.</p>}
      {current.result && (
        <>
          <label>
            Translation
            <textarea
              value={current.result}
              readOnly={voice.active || busy}
              onChange={(event) => setDraft({ result: event.target.value })}
            />
          </label>
          <p>
            Review names, numbers and destinations before using the translation.
          </p>
          {capabilities.synthesis.includes(target) && (
            <label>
              <input
                type="checkbox"
                checked={devicePlayback}
                onChange={(event) => setDevicePlayback(event.target.checked)}
              />{' '}
              Use device playback
            </label>
          )}
          <Playback
            text={current.result}
            language={target}
            cloud={
              !devicePlayback &&
              capabilities.sarvam &&
              capabilities.synthesis.includes(target)
            }
            disabled={voice.active || busy}
          />
        </>
      )}
      {(voice.error || error) && <p role="alert">{voice.error || error}</p>}
    </section>
  )
}
