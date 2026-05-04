// Clock Wraps any HTMLMediaElement (audio or video) so currentTime is driven by the audio hardware sample
// clock instead of a software timer.

export function createClock() {
  let el: HTMLMediaElement | null = null
  const listeners = new Set<() => void>()

  const emit = () => listeners.forEach((fn) => fn())

  return {
    attach: (m: HTMLMediaElement) => {
      el = m
      m.addEventListener("seeked", emit)
      m.addEventListener("timeupdate", emit)
    },
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    play: () => el?.play(),
    pause: () => el?.pause(),
    seek: (t: number) => { if (el) el.currentTime = t },
    get time() { return el?.currentTime ?? 0 },
    get duration() { return el?.duration ?? 0 },
  }
}
export const clock = createClock()
export type Clock = ReturnType<typeof createClock>
