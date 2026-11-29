import { useRef, useState } from 'react'
import { post } from '../plans/api'
import { useVoice } from '../voice/useVoice'
import { browserSpeech } from '../voice/provider'
import { sarvamSpeech } from '../voice/sarvam'
import { languages, type SpeechCapabilities } from '../voice/capabilities'
import { Playback } from '../voice/Playback'
import { Waveform } from './Waveform'

const ridePhrases = [
  { en: 'How much is the fare?', hi: 'किराया कितना है?', mr: 'भाडे किती आहे?' },
  {
    en: 'Will you go by the meter?',
    hi: 'क्या आप मीटर से चलेंगे?',
    mr: 'तुम्ही मीटरप्रमाणे जाल का?',
  },
  { en: 'Please stop here.', hi: 'कृपया यहाँ रोकिए।', mr: 'कृपया इथे थांबा.' },
]

export function Translation({
  capabilities,
  available,
  destination = '',
}: {
  capabilities: SpeechCapabilities
  available: boolean
  destination?: string
}) {
  const [left, setLeft] = useState('en-IN')
  const [right, setRight] = useState(() =>
    /\b(?:maharashtra|pune|mumbai|nagpur|nashik)\b/i.test(destination) &&
    capabilities.sarvam &&
    capabilities.translation.includes('mr-IN')
      ? 'mr-IN'
      : 'hi-IN',
  )
  const [side, setSide] = useState(0)
  const [drafts, setDrafts] = useState(() => [
    {
      source: destination ? `Please take me to ${destination}.` : '',
      result: '',
    },
    { source: '', result: '' },
  ])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [devicePlayback, setDevicePlayback] = useState(false)
  const [deviceDictation, setDeviceDictation] = useState(false)
  const translating = useRef(false)
  const online = capabilities.sarvam || available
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
    (text) => void translate(text),
  )
  function changeLanguage(index: number, value: string) {
    if (index === 0) setLeft(value)
    else setRight(value)
    setDrafts((values) => values.map((draft) => ({ ...draft, result: '' })))
  }
  async function translate(text = current.source) {
    if (
      !online ||
      sourceLanguage === target ||
      translating.current ||
      !text.trim()
    )
      return
    translating.current = true
    setBusy(true)
    setError('')
    setDraft({ result: '' })
    try {
      const data = capabilities.sarvam
        ? await post<{ text: string }>('speech/translate', {
            text,
            source: sourceLanguage,
            target,
          })
        : await post<{ text: string }>('translate', {
            text,
            target: target === 'en-IN' ? 'English' : 'Hindi',
          })
      setDraft({ result: data.text })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Translation failed.')
    } finally {
      translating.current = false
      setBusy(false)
    }
  }
  const phraseLanguage =
    right === 'mr-IN' ? 'mr' : right === 'hi-IN' ? 'hi' : null
  return (
    <section className="content-card translate-pane">
      <h2>{destination ? 'Talk to your driver' : 'Two-way translation'}</h2>
      <p>
        {online
          ? 'Pick who is speaking. Finish recording to translate their turn.'
          : 'Live translation is unavailable. You can still use the ride phrases below.'}
      </p>
      {destination && (
        <p className="ride-destination">
          <strong>Destination</strong> {destination}
        </p>
      )}
      <div className="speaker-controls">
        {[left, right].map((value, index) => (
          <div key={index === 0 ? 'speaker-1' : 'speaker-2'}>
            <label>
              {index === 0 ? 'Your language' : destination ? 'Driver’s language' : 'Their language'}
              <select
                value={value}
                disabled={busy || voice.active}
                onChange={(event) => changeLanguage(index, event.target.value)}
              >
                {languages
                  .filter((lang) =>
                    capabilities.sarvam
                      ? capabilities.translation.includes(lang.code)
                      : (online
                          ? ['en-IN', 'hi-IN']
                          : ['en-IN', 'hi-IN', 'mr-IN']
                        ).includes(lang.code),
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
              {index === 0 ? 'I’m speaking' : 'Other person is speaking'}
            </button>
          </div>
        ))}
      </div>
      {side === 0 && left === 'en-IN' && phraseLanguage && (
        <details className="ride-phrases" open={!online || !!destination}>
          <summary>Quick ride phrases</summary>
          <div className="task-tools">
            {ridePhrases.map((phrase) => (
              <button
                type="button"
                key={phrase.en}
                disabled={busy || voice.active}
                onClick={() => {
                  setError('')
                  setDraft({
                    source: phrase.en,
                    result: phrase[phraseLanguage],
                  })
                }}
              >
                {phrase.en}
              </button>
            ))}
          </div>
        </details>
      )}
      <div className="conversation-wave">
        <Waveform state={voice.state} />
      </div>
      {capabilities.sarvam && (
        <label className="talk-option">
          <input
            type="checkbox"
            checked={deviceDictation}
            disabled={voice.active}
            onChange={(event) => setDeviceDictation(event.target.checked)}
          />{' '}
          Use browser dictation
        </label>
      )}
      <div className="task-tools talk-capture">
        <button
          type="button"
          className="button primary"
          disabled={
            !online ||
            left === right ||
            busy ||
            ['starting', 'processing'].includes(voice.state)
          }
          onClick={voice.state === 'listening' ? voice.stop : voice.start}
        >
          {voice.state === 'listening'
            ? 'Finish and translate'
            : side === 0
              ? 'Speak my turn'
              : 'Record their reply'}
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
          !online ||
          busy ||
          voice.active ||
          !current.source.trim() ||
          left === right
        }
        onClick={() => void translate()}
      >
        Translate
      </button>
      {left === right && <p>Choose two different languages.</p>}
      {current.result && (
        <>
          <label className="talk-result">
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
          <Playback
            text={current.result}
            language={target}
            cloud={
              !devicePlayback &&
              capabilities.sarvam &&
              capabilities.synthesis.includes(target)
            }
            disabled={voice.active || busy}
            compact
          />
          {capabilities.sarvam && capabilities.synthesis.includes(target) && (
            <label className="talk-option">
              <input
                type="checkbox"
                checked={devicePlayback}
                onChange={(event) => setDevicePlayback(event.target.checked)}
              />{' '}
              Use device playback
            </label>
          )}
        </>
      )}
      {(voice.error || error) && <p role="alert">{voice.error || error}</p>}
    </section>
  )
}
