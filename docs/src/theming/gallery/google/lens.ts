// A ring of swell as a displacement map: red and green push outward along a bump at FRONT of the
// radius, narrow ahead of it and wide behind. Stretched over the shockwave's circle each frame.
const FRONT = 0.8
let map: string | null = null

export function lensMap() {
  if (map || typeof document === 'undefined') return map
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const image = ctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size) * 2 - 1
      const ny = ((y + 0.5) / size) * 2 - 1
      const d = Math.hypot(nx, ny)
      const u = (d - FRONT) / (d > FRONT ? 0.07 : 0.17)
      const lift = d < 1 ? Math.exp(-u * u) : 0
      const i = (y * size + x) * 4
      image.data[i] = 128 - 127 * (d > 0 ? nx / d : 0) * lift
      image.data[i + 1] = 128 - 127 * (d > 0 ? ny / d : 0) * lift
      image.data[i + 2] = 128
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  map = canvas.toDataURL()
  return map
}

/** The map's size for a ring of `radius` px: the front sits at FRONT of the image's half width. */
export const lensBox = (radius: number) => (radius * 2) / FRONT
