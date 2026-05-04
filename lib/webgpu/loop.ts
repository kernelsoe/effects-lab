export type FrameInfo = {
  /** Seconds since loop start. */
  time: number
  /** Seconds since previous frame. */
  delta: number
  /** 0-based frame index. */
  frame: number
}

export type Loop = {
  start(): void
  stop(): void
  readonly running: boolean
  dispose(): void
}

export function createLoop(_onFrame: (info: FrameInfo) => void): Loop {
  throw new Error("not implemented: createLoop")
}
