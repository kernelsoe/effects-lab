// Clock Wraps any HTMLMediaElement (audio or video) so currentTime is driven by the audio hardware sample
// clock instead of a software timer.
type ClockEvent = "time" | "ended" | "meta" | "attach" | "detach"

export function createClock() {
  let el: HTMLMediaElement | null = null
  const listeners = new Map<ClockEvent, Set<() => void>>()

  const emit = (event: ClockEvent) =>
    listeners.get(event)?.forEach((fn) => fn())

  return {
    attach: (m: HTMLMediaElement) => {
      el = m

      const onTime = () => emit("time")
      const onEnded = () => {
        emit("time")
        emit("ended") // for final time sync
      }
      const onMeta = () => emit("meta")

      m.addEventListener("seeked", onTime)
      m.addEventListener("timeupdate", onTime)
      m.addEventListener("ended", onEnded)
      m.addEventListener("loadedmetadata", onMeta)

      // Catch up subscribers if metadata is already loaded
      // Important: Subscribe before attach to receive catch-up emits
      if (m.readyState >= 1) emit("meta")

      emit("attach")

      return () => {
        m.removeEventListener("seeked", onTime)
        m.removeEventListener("timeupdate", onTime)
        m.removeEventListener("ended", onEnded)
        m.removeEventListener("loadedmetadata", onMeta)

        emit("detach")
        if (el === m) el = null
      }
    },
    subscribe(event: ClockEvent, fn: () => void) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event)!.add(fn)
      return () => listeners.get(event)!.delete(fn)
    },
    play: () => el?.play(),
    pause: () => el?.pause(),
    seek: (t: number) => {
      if (el) el.currentTime = t
    },
    get time() {
      return el?.currentTime ?? 0
    },
    get duration() {
      return el?.duration ?? 0
    },
    get ended() {
      return el?.ended ?? false
    },
    // Type-narrowed accessor for the rVFC API (video-only).
    get videoEl(): HTMLVideoElement | null {
      return el instanceof HTMLVideoElement ? el : null
    },
  }
}
export const clock = createClock()
export type Clock = ReturnType<typeof createClock>
