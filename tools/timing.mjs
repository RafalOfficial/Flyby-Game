// Collect renderer submission intervals in an isolated test page. The two
// depth-independent scenes are separated by exactly one depth-only clear.
// These timings include game logic and waiting for refresh, not display scanout.
export async function beginTiming(page) {
  await page.evaluate(() => {
    const gl = document.querySelector('#view').getContext('webgl2')
    const clear = gl.clear.bind(gl)
    const stamps = []
    gl.clear = (mask) => {
      if (mask === gl.DEPTH_BUFFER_BIT && document.body.dataset.state === 'flying')
        stamps.push(performance.now())
      clear(mask)
    }
    window.submissionTimes = stamps
  })
}
export async function finishTiming(page, discard = 0) {
  return page.evaluate((skip) => {
    const times = window.submissionTimes
    const frames = times.filter((t) => t >= times[0] + skip)
    if (frames.length < 2) throw new Error('Insufficient render timing samples')
    const gaps = frames
      .slice(1)
      .map((t, i) => t - frames[i])
      .sort((a, b) => a - b)
    const duration = (frames[frames.length - 1] - frames[0]) / 1000
    const percentile = (q) => Number(gaps[Math.min(Math.floor(q * gaps.length), gaps.length - 1)].toFixed(2))
    return {
      frames: frames.length,
      seconds: +duration.toFixed(2),
      fps: +(gaps.length / duration).toFixed(3),
      medianMs: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      maxMs: percentile(1),
      over50ms: gaps.filter((d) => d > 50).length,
      over100ms: gaps.filter((d) => d > 100).length,
    }
  }, discard)
}
