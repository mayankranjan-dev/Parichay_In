import { api } from '../plans/api'
import type { SpeechProvider } from './provider'

export const sarvamSpeech: SpeechProvider = {
  start(language, events) {
    if (!window.isSecureContext) throw new Error('insecure')
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia)
      throw new Error('unsupported')
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4'].find((type) =>
      MediaRecorder.isTypeSupported(type),
    )
    if (!mimeType) throw new Error('unsupported')
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let timeout = 0
    const chunks: Blob[] = []
    const abort = new AbortController()
    function release() {
      clearTimeout(timeout)
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
    function stop() {
      if (recorder?.state === 'recording') recorder.stop()
    }
    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((media) => {
        stream = media
        if (abort.signal.aborted) {
          release()
          return
        }
        recorder = new MediaRecorder(media, {
          mimeType,
          audioBitsPerSecond: 64000,
        })
        recorder.ondataavailable = (event) => {
          if (event.data.size) chunks.push(event.data)
        }
        recorder.onerror = () => events.error('audio-capture')
        recorder.onstop = async () => {
          release()
          if (abort.signal.aborted) return
          events.processing?.()
          const audio = new Blob(chunks, { type: mimeType })
          if (!audio.size || audio.size > 1000000) {
            events.error(audio.size ? 'recording-too-large' : 'no-speech')
            return
          }
          try {
            const result = await api<{ text: string }>(
              'speech/transcribe?codemix=true&language=' +
                encodeURIComponent(language),
              {
                method: 'POST',
                headers: { 'Content-Type': mimeType },
                body: audio,
                signal: abort.signal,
              },
            )
            if (abort.signal.aborted) return
            events.result(result.text)
            events.end()
          } catch {
            if (!abort.signal.aborted) events.error('provider-unavailable')
          }
        }
        recorder.start()
        timeout = window.setTimeout(stop, 25000)
        events.listening()
      })
      .catch((error) => {
        release()
        if (!abort.signal.aborted)
          events.error(
            error.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture',
          )
      })
    return {
      stop,
      cancel() {
        abort.abort()
        stop()
        release()
      },
    }
  },
}
