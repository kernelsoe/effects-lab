import { create } from "zustand"
import { clock } from "./clock"

// Transport store — commands and metadata only.
type TransportState = {
  isPlaying: boolean
  duration: number
  // Optimistic UI override during a scrub gesture. While set, all
  // time-reading consumers see this value; engine catches up async.
  scrubTime: number | null

  setDuration: (duration: number) => void
  setScrubTime: (time: number | null) => void

  play: () => void
  pause: () => void
  toggle: () => void
  seek: (time: number) => void
}

export const useTransport = create<TransportState>((set, get) => ({
  isPlaying: false,
  duration: 0,
  scrubTime: null,

  setDuration: (duration) => {
    set({ duration })
  },

  setScrubTime: (scrubTime) => {
    set({ scrubTime })
  },

  play: () => {
    const { seek } = get()
    if (clock.ended) { seek(0) }

    try {
      clock.play()
      set({ isPlaying: true })
    }
    catch {
      set({ isPlaying: false })
    }
  },

  pause: () => {
    clock.pause()
    set({ isPlaying: false })
  },

  toggle: () => {
    const { isPlaying, play, pause } = get()
    if (isPlaying) { pause() }
    else { play() }
  },

  seek: (time) => {
    clock.seek(time)
  },
}))
