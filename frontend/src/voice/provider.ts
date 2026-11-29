export const inputLanguages = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
]
interface Recognition {
  lang: string
  interimResults: boolean
  onstart: (() => void) | null
  onend: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>
      }) => void)
    | null
  start(): void
  stop(): void
  abort(): void
}
interface Callbacks {
  listening(): void
  processing?(): void
  result(text: string): void
  error(code: string): void
  end(): void
}
export interface VoiceSession {
  stop(): void
  cancel(): void
}
export interface SpeechProvider {
  start(language: string, events: Callbacks): VoiceSession
}
const errors: Record<string, string> = {
  unsupported:
    'This browser has no speech recognition. Type your request below.',
  insecure: 'Voice input needs HTTPS or localhost. You can still type below.',
  'not-allowed':
    'Microphone access was blocked. Allow the microphone in site and device settings, then retry.',
  'service-not-allowed':
    'The browser blocked its speech service. Try another supported browser or type below.',
  'audio-capture':
    'The microphone could not capture audio. Check your selected input device.',
  network:
    'The browser lost contact with its speech service. Try standalone Chrome on localhost or HTTPS, select a configured transcription provider, or type your request.',
  'provider-unavailable': 'The transcription provider could not respond. Retry or type your request.',
  'recording-too-large': 'The recording is too large. Try a shorter request.',
  'no-speech':
    'No speech was detected. Try again and speak after Listening appears.',
  'language-not-supported':
    'This speech service cannot recognise the selected language. Choose another input language or type below.',
  aborted: 'The browser interrupted voice input. Retry when ready.',
  timeout: 'The speech service did not respond. Retry or type your request.',
}
export function describeError(code: string) {
  return (
    errors[code] ?? 'Voice input failed (' + code + '). Retry or type below.'
  )
}
export const browserSpeech: SpeechProvider = {
  start(language, events) {
    if (!window.isSecureContext) throw new Error('insecure')
    const host = window as Window & {
      SpeechRecognition?: new () => Recognition
      webkitSpeechRecognition?: new () => Recognition
    }
    const Recognition = host.SpeechRecognition ?? host.webkitSpeechRecognition
    if (!Recognition) throw new Error('unsupported')
    const recognition = new Recognition()
    recognition.lang = language
    recognition.interimResults = true
    recognition.onstart = events.listening
    recognition.onresult = (e) =>
      events.result(
        Array.from(e.results, (r) => r[0].transcript)
          .join(' ')
          .trim(),
      )
    recognition.onerror = (e) => events.error(e.error)
    recognition.onend = events.end
    recognition.start()
    return {
      stop: () => recognition.stop(),
      cancel() {
        recognition.onresult =
          recognition.onstart =
          recognition.onend =
          recognition.onerror =
            null
        recognition.abort()
      },
    }
  },
}
