// Summarise the in-game frame counter samples from tools/endurance.mjs.
import { readFileSync } from 'node:fs'
const rows = readFileSync(process.argv[2] || 'qa/endurance.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
const { gpu, plane, quality, viewport } = rows.shift()
const finish = rows.at(-1)?.finish
const timing = rows.at(-1)?.timing
const frames = rows.filter((s) => s.state === 'flying' && s.fps > 0)
const fps = frames.map((s) => s.fps).sort((a, b) => a - b)
if (!frames.length) throw Error('No flight samples in the log yet.')
const last = rows.findLast((row) => row.state)
const passed = finish?.match(/Checkpoints (?:flown|reached)\s+(\d+)/i)
const avg = fps.reduce((a, b) => a + b, 0) / fps.length
const bestArea = viewport
  ? viewport.width * viewport.height
  : Math.max(...frames.map((s) => s.view[0] * s.view[1]))
const fullResolution = frames.filter((s) => s.view[0] * s.view[1] === bestArea).length
const sizes = [...new Set(frames.map((s) => s.view.join('x')))]
console.log(
  JSON.stringify(
    {
      gpu,
      plane,
      quality,
      viewport,
      finish,
      timing,
      lastPollSeconds: +last.wall.toFixed(2),
      gameClock: finish?.match(/\d+:\d+\.\d/)?.[0] || last.elapsed,
      completed: passed ? Number(passed[1]) : last.completed,
      samples: fps.length,
      mean: +avg.toFixed(2),
      median: fps[fps.length >> 1],
      min: fps[0],
      max: fps.at(-1),
      atLeast58: fps.filter((f) => f >= 58).length,
      fullResolution,
      sizes,
    },
    null,
    2,
  ),
)
