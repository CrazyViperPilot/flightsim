// Wall time in ms, absolute recording time in seconds (also for trimmed traces).
export class ReplayClock {
  playing = true
  time: number
  private last?: number
  private speed = 1

  constructor(
    readonly start: number,
    readonly end: number,
  ) {
    this.time = start
  }

  tick(now: number) {
    const elapsed = Math.max(0, now - (this.last ?? now))
    this.last = Math.max(this.last ?? now, now)
    if (this.playing) this.seek(this.time + (elapsed * this.speed) / 1000, this.last)
    return this.time
  }

  seek(time: number, now: number) {
    this.last = now
    this.time = Math.max(this.start, Math.min(this.end, time))
    if (this.time === this.end) this.playing = false
  }

  rate(speed: number, now: number) {
    this.tick(now)
    this.speed = speed
  }

  toggle(now: number) {
    // Pause on the displayed frame, including on slow devices.
    this.last = now
    if (this.time === this.end) this.seek(this.start, now)
    this.playing = !this.playing
  }
}
