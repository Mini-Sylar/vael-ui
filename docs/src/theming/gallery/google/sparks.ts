// Points of light over the field: dots that gather into a point before something starts,
// and sparks thrown off when it lands. Each has a soft halo and a bright core.

type Mote = {
  /** Start and end, in CSS px. */
  x0: number
  y0: number
  x1: number
  y1: number
  born: number
  life: number
  size: number
  color: string
  /** Gathering motes ease in and fade at the end; sparks leave fast and slow down. */
  gather: boolean
}

export function createSparks(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let motes: Mote[] = []
  let scale = 1

  const easeOut = (k: number) => 1 - (1 - k) ** 3
  const easeIn = (k: number) => k * k * k

  return {
    size(width: number, height: number) {
      scale = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
    },
    get busy() {
      return motes.length > 0
    },
    /** Dots drawn in from a ring around a point, arriving together. */
    gather(x: number, y: number, now: number, colors: readonly string[], count = 34) {
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4
        const reach = 50 + Math.random() * 110
        const delay = Math.random() * 0.18
        motes.push({
          x0: x + Math.cos(angle) * reach,
          y0: y + Math.sin(angle) * reach * 0.6,
          x1: x,
          y1: y,
          born: now + delay,
          life: 0.45 - delay,
          size: 1.4 + Math.random() * 1.4,
          color: colors[i % colors.length]!,
          gather: true,
        })
      }
    },
    /** Sparks thrown out from a point, upward by `lift`. */
    burst(x: number, y: number, now: number, colors: readonly string[], count = 22, lift = 0) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2
        const drift = 16 + Math.random() * 46
        motes.push({
          x0: x,
          y0: y,
          x1: x + Math.cos(angle) * drift,
          y1: y + Math.sin(angle) * drift * 0.7 - lift * (0.5 + Math.random()),
          born: now + Math.random() * 0.12,
          life: 0.6 + Math.random() * 0.5,
          size: 0.7 + Math.random() * 1.3,
          color: i % 3 === 0 ? '#ffffff' : colors[i % colors.length]!,
          gather: false,
        })
      }
    },
    draw(now: number, dark: boolean) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (!motes.length) return
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
      motes = motes.filter((m) => now < m.born + m.life)
      for (const m of motes) {
        const k = (now - m.born) / m.life
        if (k < 0) continue
        const p = m.gather ? easeIn(k) : easeOut(k)
        const x = m.x0 + (m.x1 - m.x0) * p
        const y = m.y0 + (m.y1 - m.y0) * p
        const fade = Math.sin(Math.PI * k)
        const r = m.size * (m.gather ? 1 : 1 - k * 0.5)
        ctx.fillStyle = m.color
        ctx.globalAlpha = fade * (dark ? 0.28 : 0.22)
        ctx.beginPath()
        ctx.arc(x, y, r * 3.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = fade * 0.95
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    },
    clear() {
      motes = []
    },
  }
}
