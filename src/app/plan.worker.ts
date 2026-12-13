import { run } from '../engine/run'
self.onmessage = ({ data }) => {
  try {
    self.postMessage(run(data.scenario, data.goal))
  } catch {
    self.postMessage(null)
  }
}
