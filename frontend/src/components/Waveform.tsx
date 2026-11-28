import { useEffect, useRef } from 'react'
import type { VoiceState } from '../types'

const half = [
  4, 5, 8, 12, 10, 7, 14, 22, 31, 37, 29, 19, 13, 20, 31, 45, 62, 72, 60, 42,
  28, 20, 30, 47, 65, 83,
]
const bars = [...half, 96, ...half.slice().reverse()].map((height, i) => ({
  height,
  x: i * 8,
}))

export function Waveform({ state }: { state: VoiceState }) {
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const element = svg.current
    if (
      !element ||
      state !== 'listening' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.AudioContext
    )
      return
    let disposed = false
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    let frame = 0
    const close = () => {
      for (const track of stream?.getTracks() ?? []) track.stop()
      if (context && context.state !== 'closed')
        void context.close().catch(() => {})
    }
    async function meter() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (disposed) {
        close()
        return
      }
      context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Uint8Array(analyser.fftSize)
      function draw() {
        if (disposed) return
        if (context?.state === 'running') {
          analyser.getByteTimeDomainData(samples)
          let sum = 0
          for (const sample of samples) sum += ((sample - 128) / 128) ** 2
          element?.style.setProperty(
            '--level',
            String(Math.min(1.2, 0.35 + 5 * Math.sqrt(sum / samples.length))),
          )
        }
        frame = requestAnimationFrame(draw)
      }
      draw()
    }
    void meter().catch(close)
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      close()
      element.style.removeProperty('--level')
    }
  }, [state])
  return (
    <svg
      className={'wave ' + state}
      ref={svg}
      viewBox="0 0 422 106"
      aria-hidden="true"
    >
      {bars.map(({ height, x }, i) => (
        <rect
          key={x}
          x={x}
          y={(106 - height) / 2}
          width="4.5"
          height={height}
          rx="2.25"
          style={{
            animationDelay: '-' + Math.abs(i - half.length) * 0.07 + 's',
          }}
        />
      ))}
    </svg>
  )
}
