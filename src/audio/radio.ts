import type { Message } from '../radio'
import clips from '../radio/clips.json'

// Flite atlas offsets are in mono samples at 16 kHz, before device resampling.
export class RadioSound {
  private bank?: AudioBuffer
  private source?: AudioBufferSourceNode
  private current?: Message
  private started = 0
  private loading = false
  constructor(
    private context: BaseAudioContext,
    private output: AudioNode,
  ) {}
  load() {
    if (this.bank || this.loading) return
    this.loading = true
    void fetch(import.meta.env.BASE_URL + 'audio/radio.mp3')
      .then(async (file) => {
        if (file.ok) this.bank = await this.context.decodeAudioData(await file.arrayBuffer())
      })
      .catch(() => {})
      .finally(() => {
        this.loading = false
      })
  }
  stop() {
    this.source?.stop()
    this.source?.disconnect()
    this.current = this.source = undefined
  }
  play(message: Message | undefined, time: number) {
    const c = this.context
    if (!message || !this.bank) {
      if (this.current) this.stop()
      return
    }
    const offset = time - message.time
    if (this.current === message && Math.abs(c.currentTime - this.started - offset) < 0.35) return
    this.stop()
    this.current = message
    this.started = c.currentTime - offset
    const scale = this.bank.sampleRate / 16000
    const data = this.bank.getChannelData(0)
    const parts = message.clips.map((key) => {
      const [from, length] = clips[key as keyof typeof clips]
      return data.subarray(Math.round(from * scale), Math.round((from + length) * scale))
    })
    const edge = Math.round(c.sampleRate * 0.085),
      gap = Math.round(c.sampleRate * 0.035)
    const length = parts.reduce((sum, p) => sum + p.length + gap, edge * 2)
    if (offset >= length / c.sampleRate) return
    const buffer = c.createBuffer(1, length, c.sampleRate)
    const samples = buffer.getChannelData(0)
    let pos = edge
    for (const part of parts) {
      samples.set(part, pos)
      pos += part.length + gap
    }
    // Mix seeded hiss and two short squelch bursts into the same source.
    let seed = 73
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const d = Math.min(i, length - i - 1) / c.sampleRate
      samples[i] = 0.58 * samples[i] + (seed / 2147483648 - 1) * (0.012 + 0.23 * Math.exp(-d * 80))
    }
    const source = (this.source = c.createBufferSource())
    source.buffer = buffer
    source.connect(this.output)
    source.start(0, offset)
  }
}
