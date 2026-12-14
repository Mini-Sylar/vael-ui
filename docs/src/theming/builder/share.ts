import type { ThemeJson } from './types'

// A theme in a link: JSON, deflated, base64url. Long themes stay short enough for an address.
const toBase64Url = (bytes: Uint8Array) => {
  let text = ''
  for (let at = 0; at < bytes.length; at += 0x8000)
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

const pipe = async (
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())

export async function encodeTheme(theme: ThemeJson): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(theme))
  return toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))
}

// Only strings and objects, a few levels deep: a link is someone else's text.
function isTheme(value: unknown, depth = 0): value is ThemeJson {
  return (
    depth < 10 &&
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((inner) => typeof inner === 'string' || isTheme(inner, depth + 1))
  )
}

/** The theme a link holds; one that doesn't read gives `undefined`. */
export async function decodeTheme(text: string): Promise<ThemeJson | undefined> {
  try {
    const bytes = await pipe(fromBase64Url(text), new DecompressionStream('deflate-raw'))
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return isTheme(value) ? value : undefined
  } catch {
    return undefined
  }
}

/** A gallery theme as plain data: code hooks (`use`) can't travel in a link. */
export function toJson(value: unknown): ThemeJson {
  const out: ThemeJson = {}
  for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
    if (typeof inner === 'string') out[key] = inner
    else if (typeof inner === 'number') out[key] = String(inner)
    else if (inner && typeof inner === 'object') {
      const nested = toJson(inner)
      if (Object.keys(nested).length) out[key] = nested
    }
  }
  return out
}
