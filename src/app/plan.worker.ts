import { compute } from '../engine/run'
import type { Scenario } from '../engine/types'

self.onmessage = ({ data }: MessageEvent<Scenario>) => {
  try {
    self.postMessage(compute(data))
  } catch {
    self.postMessage(null)
  }
}
