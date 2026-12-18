// Build a small self-contained chart from the flight log. Only the flight
// measurements are included, never a local URL or browser profile information.
import { readFileSync, writeFileSync } from 'node:fs'
import { aircraft, regions, total } from '../src/flight.js'
import { clock } from '../src/ui.js'
import { strict as assert } from 'node:assert'

const source = process.argv[2] || 'qa/endurance.jsonl'
const target = process.argv[3] || 'qa/profile.svg'
const rows = readFileSync(source, 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l))
const settings = rows.shift()
const report = rows.at(-1)
assert.ok(report.finish?.includes(`${total} / ${total}`), 'a completed rally log is required')
const name = aircraft.find((f) => f.id === (settings.plane || 'kestrel'))?.name
assert.ok(name)
const parseClock = (t) => {
  const [m, s] = t.split(':')
  return 60 * Number(m) + Number(s)
}
const stamp = report.finish.match(/\d+:\d+\.\d/)[0]
const end = parseClock(stamp)
const samples = rows.filter((s) => s.state === 'flying' && s.fps > 0)
const x = (t) => +(72 + (t / end) * 1072).toFixed(1)
const ground = 263
const upper = Math.max(1500, Math.ceil(Math.max(...samples.map((s) => Number(s.alt))) / 500) * 500)
const altitude = (a) => +(ground - (155 * Number(a)) / upper).toFixed(1)
const ceiling = Math.max(75, Math.ceil(Math.max(...samples.map((s) => s.fps)) / 15) * 15)
const rate = (f) => +(437 - (125 * f) / ceiling).toFixed(1)
const path = (fn) => samples.map((s, i) => (i ? 'L' : 'M') + x(parseClock(s.elapsed)) + ' ' + fn(s)).join(' ')
const profile = path((s) => altitude(s.alt))
const left = x(parseClock(samples[0].elapsed)),
  right = x(parseClock(samples.at(-1).elapsed))
const line = (x, y, X, Y, color = '#2b4457', width = 1) =>
  `<path d="M${x} ${y}L${X} ${Y}" stroke="${color}" stroke-width="${width}"/>`
const text = (s, x, y, px = 15, align = 'start', fill = '#bbd1df', weight = 500) =>
  `<text x="${x}" y="${y}" font-size="${px}" text-anchor="${align}" fill="${fill}" font-weight="${weight}">${s}</text>`
const time = clock(end).slice(0, 5)
const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="1180" height="500" viewBox="0 0 1180 500" font-family="Inter,Segoe UI,Arial,sans-serif">
<title>Solara Coast flight profile and sampled frame rate</title>
<desc>${name} on an assisted run. All ${total} checkpoints in ${stamp}. The altitude series follows the coast into the alpine pass and back down. The lower plot shows the one-second frame counter sampled every five seconds.</desc>
<defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
<stop offset="0" stop-color="#ffce39" stop-opacity=".5"/><stop offset="1" stop-color="#ffce39" stop-opacity=".035"/>
</linearGradient></defs>
<rect width="1180" height="500" rx="18" fill="#102535"/>`,
]
svg.push(text('Solara Coast', 32, 44, 25, 'start', '#f2f8fb', 750))
svg.push(text(name + '    /    ' + total + ' gates    /    ' + stamp, 1146, 43, 17, 'end', '#ffda67', 600))
svg.push(text('Altitude in metres', 72, 84, 17, 'start', '#f6f7ee', 650))
svg.push(text('Frames per second', 72, 314, 17, 'start', '#f6f7ee', 650))
svg.push(text('One-second readings sampled every five seconds', 1144, 314, 14, 'end'))
for (let n = 0; n <= upper; n += 500) {
  svg.push(line(72, altitude(n), 1144, altitude(n)), text(n, 59, altitude(n) + 5, 14, 'end'))
}
for (let n = 0; n < ceiling; n += 30) {
  svg.push(line(72, rate(n), 1144, rate(n)), text(n, 59, rate(n) + 5, 14, 'end'))
}
const starts = regions.map(([i]) =>
  i === 0 ? 72 : x(parseClock(samples.find((s) => s.completed >= i).elapsed)),
)
for (const [i, [, name]] of regions.entries()) {
  const l = starts[i]
  const r = starts[i + 1] || 1144
  svg.push(line(l, 99, l, 263, '#304b60'))
  svg.push(text(name, Math.round((l + r) * 0.5), 283, 13, 'middle', '#e6f4fb', 600))
}
svg.push(`<path d="${profile} L${right} ${ground} L${left} ${ground}Z" fill="url(#wash)"/>`)
svg.push(`<path d="${profile}" stroke-linejoin="round" fill="none" stroke="#ffce39" stroke-width="3"/>`)
svg.push(
  `<path d="${path((s) => rate(s.fps))}" stroke-linejoin="round" stroke="#58e8c1" fill="none" stroke-width="3"/>`,
)
for (let t = 0; t <= end - 70; t += end > 940 ? 300 : 120) {
  svg.push(line(x(t), 438, x(t), 446, '#6f92ac'))
  svg.push(text(clock(t).slice(0, 5), x(t), 470, 15, 'middle'))
}
svg.push(line(1144, 438, 1144, 446, '#6f92ac'), text(time, 1144, 470, 15, 'middle'))
svg.push('</svg>')
writeFileSync(target, svg.join('\n') + '\n')
console.log(target + ' · ' + samples.length + ' live samples')
