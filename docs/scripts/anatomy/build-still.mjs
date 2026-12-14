// A still on a bench: the flask holds a counter's virtual DOM, one graduation per vnode. Lighting
// the burner (the Vapor build) boils every vnode off; turning it off refills the flask from the
// .vue reservoir. Numbers measured on a vael-ui Button counter: 13 vnodes beside 12 DOM nodes, one
// render() per click in vael-ui; none of either in vael-ui/vapor.
// Run: node docs/scripts/anatomy/build-still.mjs → docs/src/components/home/bento/stillArt.ts
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as k from './iso-kit.mjs'
import * as G from './lathe.mjs'
import { tubePieces, tubeSvg } from './tube.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, '../../src/components/home/bento/stillArt.ts')

export const VNODES = 13
const WIDTH = 640
const HEIGHT = 430

// ---- World ----
const PLATE = { x: -165, y: -55, w: 330, d: 110, r: 8 }
const PLATE_H = 10
const FOOT_H = 5
const ROD = [-140, -30]
const ROD_R = 4
const ROD_TOP = 284
const AXIS = [40, 0] // flask and burner
const GAUZE_Z = 80
const FLASK_Z = GAUZE_Z + 0.8
const RES = [-78, -6] // reservoir
const RES_Z = 216
const RES_R = 17
const VALVE = { x: -112, y: 14, w: 24, d: 20, r: 3 }
const STEAM_TOP = 290

// The flask's outer profile: a rounded heel, a straight cone, the neck and its lip.
const HEEL = 3
const BODY_R = 31
const NECK_S = 66
const NECK_R = 9.5
const LIP_S = 91
const LIP_R = 10.8
const TOP_S = 94
const GLASS = 1.7
const coneSlope = (NECK_R - BODY_R) / (NECK_S - HEEL)
const outerR = (s) =>
  s <= HEEL
    ? BODY_R - 3 + 3 * Math.sin(((s / HEEL) * Math.PI) / 2)
    : s <= NECK_S
      ? BODY_R + coneSlope * (s - HEEL)
      : NECK_R
const innerR = (s) => outerR(s) - GLASS

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [ROD[0], ROD[1], ROD_TOP + 4],
    [AXIS[0], AXIS[1], STEAM_TOP],
  ],
  WIDTH,
  HEIGHT,
  { pad: 6, azimuth: 58 },
)
const V = G.viewOf(P)
const at = (p) => k.iso(p, P)
const S = (paths, style) => k.solidSvg(paths, style)
const L = (d, style) => k.lineSvg(d, style)
const D = (points, style) => k.dotsSvg(points, style)
const up = (o) => G.frameOf(o, [0, 0, 1], [1, 0, 0], [0, 1, 0])
const FLASK = up([AXIS[0], AXIS[1], FLASK_Z])
const facing = G.angleToward(FLASK, V)

// ---- Truth: one graduation per vnode, by volume, so they spread apart up the cone. ----
const SAMPLES = 2000
const FULL_S = 44 // the liquid line with all 13 vnodes
const volumeTo = (() => {
  const table = [0]
  for (let i = 1; i <= SAMPLES; i++) {
    const s = (i / SAMPLES) * FULL_S
    const r = innerR(s - FULL_S / SAMPLES / 2)
    table.push(table[i - 1] + Math.PI * r * r * (FULL_S / SAMPLES))
  }
  return table
})()
const FULL_V = volumeTo[SAMPLES]
const levelOf = (vnodes) => {
  const want = (vnodes / VNODES) * FULL_V
  let i = 0
  while (i < SAMPLES && volumeTo[i] < want) i++
  return (i / SAMPLES) * FULL_S
}
const GRADS = Array.from({ length: VNODES }, (_, i) => levelOf(i + 1))

// ---- Base ----
function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`]
  const feet = k
    .corners(PLATE, 22)
    .sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P))
  for (const [x, y] of feet) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: 'lo' }))
    out.push(
      S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: 'mid' }),
    )
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: 'mid' }))
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: 'lo' }))
  const screws = k.corners(PLATE, 10)
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(''), { tone: 'lo' }))
  out.push(
    D(
      screws.map(([x, y]) => at([x, y, 0])),
      { size: 0.5 },
    ),
  )
  // A ruler strip along the front edge.
  const strip = { x: PLATE.x + 40, y: PLATE.y + PLATE.d - 14, w: PLATE.w - 80, d: 7, r: 1 }
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: 'lo', crease: 'none' }))
  const ticks = k.topTicks(
    strip.x + 4,
    strip.x + strip.w - 4,
    4,
    5,
    strip.y + 0.8,
    0.6,
    [2, 3.6],
    P,
  )
  out.push(L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }))
  out.push(
    D([at([strip.x + 2, strip.y + 3.5, 0.6]), at([strip.x + strip.w - 2, strip.y + 3.5, 0.6])], {
      size: 0.45,
    }),
  )
  // The maker's plate, three rule lines of print.
  const label = { x: PLATE.x + PLATE.w - 58, y: PLATE.y + 10, w: 44, d: 22, r: 1.5 }
  out.push(S(k.slabOf(label, 0, 0.8, P, 3, 0.4), { tone: 'lo', crease: 'none' }))
  for (const [i, w] of [30, 22, 26].entries()) {
    const y = label.y + 6 + i * 5
    out.push(
      L(k.lineOnTop([label.x + 6, y], [label.x + 6 + w, y], 0.8, P), { tone: 'faint', free: true }),
    )
  }
  out.push(
    D(
      [
        at([label.x + 2.5, label.y + 2.5, 0.8]),
        at([label.x + label.w - 2.5, label.y + label.d - 2.5, 0.8]),
      ],
      { size: 0.4 },
    ),
  )
  return out.join('')
}

// ---- The stand rod and its two boss-head clamps (the parts behind the flask). ----
function rod() {
  const [x, y] = ROD
  const out = []
  out.push(S(k.cylinder(x, y, 11, 0, 5, P, 40, 0.6), { tone: 'mid' }))
  out.push(S(k.cylinder(x, y, 7, 5, 4, P, 32), { tone: 'mid' }))
  out.push(L(k.knurl(x, y, 7, 5, 9, 28, P), { tone: 'lo' }))
  out.push(S(k.cylinder(x, y, ROD_R, 9, ROD_TOP - 9, P, 28), { tone: 'mid', crease: 'none' }))
  out.push(S(k.cylinder(x, y, ROD_R + 0.6, ROD_TOP, 2.5, P, 28, 0.3), { tone: 'mid' }))
  return out.join('')
}

function bossHead(z) {
  const [x, y] = ROD
  const out = []
  const block = { x: x - 8, y: y - 8, w: 16, d: 16, r: 2.5 }
  out.push(S(k.slabOf(block, z, 14, P, 4, 0.6), { tone: 'mid' }))
  out.push(L(k.sideSeam(block, z + 7, P, 4), { tone: 'faint' }))
  out.push(
    D(
      [
        at([block.x + 3, block.y + 3, z + 14]),
        at([block.x + block.w - 3, block.y + block.d - 3, z + 14]),
      ],
      { size: 0.45 },
    ),
  )
  // The thumb screw that grips the rod, on the side facing us.
  const ty = block.y + block.d
  out.push(
    S(k.slabOf({ x: x - 1.6, y: ty, w: 3.2, d: 4, r: 0.8 }, z + 5, 4, P, 2), {
      tone: 'mid',
      crease: 'none',
    }),
  )
  out.push(S(k.cylinder(x, ty + 6, 3.6, z + 3, 8, P, 24), { tone: 'mid' }))
  out.push(L(k.knurl(x, ty + 6, 3.6, z + 3, z + 11, 22, P), { tone: 'lo' }))
  return out.join('')
}

// A round bar from a boss head to a ring around a part.
function arm(from, to, r = 2.4) {
  const pieces = tubePieces([from, to], r, P, { maxLength: 400 })
  return pieces.map((piece) => tubeSvg(piece, { tone: 'mid' })).join('')
}

// A clamp ring round a vertical part, with its wing screw.
function collar(cx, cy, z, rIn, rOut, h, toward, open = false) {
  const F = up([cx, cy, z])
  // Round glass the ring shows through; round metal the body above covers.
  const out = [
    S(G.ringBand(0, h, rIn, rOut, F, P, open ? { hole: [h, rIn] } : {}), { tone: 'mid' }),
  ]
  out.push(L(G.arcOf(F, h / 2, rOut, P), { tone: 'faint' }))
  // The wing screw opposite the arm.
  const a = Math.atan2(toward[1], toward[0]) + Math.PI
  const sx = cx + Math.cos(a) * (rOut + 3)
  const sy = cy + Math.sin(a) * (rOut + 3)
  const W = G.frameAlong(
    [cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut, z + h / 2],
    [Math.cos(a), Math.sin(a), 0],
  )
  out.push(S(G.disc(0, 3, 1.6, W, P), { tone: 'mid' }))
  out.push(S(G.disc(3, 5, 3.2, W, P), { tone: 'mid' }))
  out.push(D([at([sx, sy, z + h / 2])], { size: 0.45 }))
  return out.join('')
}

// ---- Burner, gas line and valve ----
const BURNER = up([AXIS[0], AXIS[1], 0])
const BURNER_TOP = 34
function burner() {
  const out = []
  out.push(
    S(
      G.solidOf(
        [
          [0, 21],
          [3, 21],
          [4.4, 18.5, 1],
          [6, 12, 1],
          [7.5, 7],
        ],
        BURNER,
        P,
      ),
      { tone: 'mid' },
    ),
  )
  out.push(L(G.arcOf(BURNER, 1.5, 21, P), { tone: 'faint' }))
  out.push(S(G.disc(7.5, BURNER_TOP, 5.2, BURNER, P), { tone: 'mid' }))
  // The air collar, with its two ports.
  out.push(S(G.disc(13, 22, 6.6, BURNER, P), { tone: 'mid' }))
  out.push(
    L(
      G.ribsOf(BURNER, 13, 22, 6.6, 26, P, { seams: true, fade: [0.05, 0.5] })
        .map((r) => r.d ?? r)
        .join(''),
      { tone: 'faint' },
    ),
  )
  const port = G.pointOf(BURNER, 17.5, 6.7, facing)
  out.push(L(k.sideRing(port, 1.8, 'x', P), { tone: 'lo' }))
  out.push(S(G.disc(BURNER_TOP - 2.5, BURNER_TOP, 6.2, BURNER, P, { bevel: 0.4 }), { tone: 'mid' }))
  out.push(L(G.circleOf(BURNER, BURNER_TOP, 4, P), { tone: 'lo' }))
  return out.join('')
}

const INLET = [AXIS[0] - 22, AXIS[1], 3.6]
function gasLine() {
  const out = []
  // The hose nipple out of the burner's foot, toward the valve.
  const N = G.frameAlong([AXIS[0] - 15, AXIS[1], 3.6], [-1, 0, 0])
  out.push(S(G.disc(0, 7, 2.2, N, P), { tone: 'mid' }))
  for (const s of [2, 4.5]) out.push(S(G.disc(s, s + 1.2, 2.8, N, P), { tone: 'mid' }))
  // The rubber hose, lying on the bench.
  const valveOut = [VALVE.x + VALVE.w + 4, VALVE.y + VALVE.d / 2, 4]
  const route = G.fillet(
    [
      INLET,
      [INLET[0] - 10, INLET[1], 2.8],
      [INLET[0] - 34, INLET[1] + 26, 2.8],
      [valveOut[0] + 30, valveOut[1] + 6, 2.8],
      valveOut,
    ],
    12,
    9,
  )
  for (const piece of tubePieces(route, 2.8, P, {
    maxLength: 400,
    rings: { pitch: 2.4, fade: [0.15, 0.6] },
  }))
    out.push(tubeSvg(piece, { tone: 'mid' }))
  // The valve block and its spout.
  out.push(S(k.slabOf(VALVE, 0, 12, P, 4, 0.6), { tone: 'mid' }))
  out.push(L(k.sideSeam(VALVE, 6, P, 4), { tone: 'faint' }))
  out.push(
    D(
      [
        [VALVE.x + 3, VALVE.y + 3],
        [VALVE.x + VALVE.w - 3, VALVE.y + 3],
        [VALVE.x + 3, VALVE.y + VALVE.d - 3],
      ].map(([x, y]) => at([x, y, 12])),
      { size: 0.45 },
    ),
  )
  const O = G.frameAlong([VALVE.x + VALVE.w, VALVE.y + VALVE.d / 2, 4], [1, 0, 0])
  out.push(S(G.disc(0, 4, 2.4, O, P), { tone: 'mid' }))
  out.push(S(G.disc(1.2, 2.4, 3, O, P), { tone: 'mid' }))
  // The gas tap's knob.
  const [kx, ky] = KNOB
  out.push(S(k.cylinder(kx, ky, 4, 12, 2, P, 24), { tone: 'mid' }))
  out.push(S(k.cylinder(kx, ky, 7.5, 14, 5, P, 36, 0.5), { tone: 'mid' }))
  out.push(L(k.knurl(kx, ky, 7.5, 14, 19, 34, P), { tone: 'lo' }))
  out.push(L(k.ring(kx, ky, 5, 19, P, 24), { tone: 'faint' }))
  return out.join('')
}
const KNOB = [VALVE.x + VALVE.w / 2, VALVE.y + VALVE.d / 2]
const knobMark = (on) => {
  const a = on ? 0 : Math.PI / 2
  const [kx, ky] = KNOB
  return k.lineOnTop(
    [kx + Math.cos(a) * 1.4, ky + Math.sin(a) * 1.4],
    [kx + Math.cos(a) * 6.4, ky + Math.sin(a) * 6.4],
    19,
    P,
  )
}

// ---- Tripod and gauze ----
const LEG_ANGLES = [Math.PI * 0.62, Math.PI * 1.3, Math.PI * 1.95]
function legs(which) {
  const out = []
  for (const a of LEG_ANGLES) {
    const top = [AXIS[0] + Math.cos(a) * 31, AXIS[1] + Math.sin(a) * 31, GAUZE_Z - 3]
    const foot = [AXIS[0] + Math.cos(a) * 46, AXIS[1] + Math.sin(a) * 46, 0]
    const near = k.depthOf(foot, P) > k.depthOf([AXIS[0], AXIS[1], 0], P)
    if ((which === 'front') !== near) continue
    for (const piece of tubePieces([top, foot], 1.7, P, { maxLength: 400 }))
      out.push(tubeSvg(piece, { tone: 'mid' }))
    out.push(S(k.cylinder(foot[0], foot[1], 2.6, 0, 1.2, P, 16), { tone: 'lo' }))
  }
  return out.join('')
}

function gauze() {
  const out = []
  const F = up([AXIS[0], AXIS[1], GAUZE_Z - 4])
  out.push(S(G.ringBand(0, 3.2, 29.5, 33, F, P), { tone: 'mid' }))
  const sheet = { x: AXIS[0] - 38, y: AXIS[1] - 38, w: 76, d: 76, r: 2 }
  out.push(S(k.slabOf(sheet, GAUZE_Z - 0.8, 0.8, P, 3), { tone: 'lo', crease: 'none' }))
  const mesh = []
  for (let i = 4; i < 76; i += 4) {
    mesh.push(k.lineOnTop([sheet.x + i, sheet.y], [sheet.x + i, sheet.y + sheet.d], GAUZE_Z, P))
    mesh.push(k.lineOnTop([sheet.x, sheet.y + i], [sheet.x + sheet.w, sheet.y + i], GAUZE_Z, P))
  }
  out.push(L(mesh.join(''), { tone: 'faint' }))
  out.push(L(k.ring(AXIS[0], AXIS[1], 24, GAUZE_Z, P, 48), { tone: 'lo' }))
  return out.join('')
}

// ---- The flask ----
const flaskProfile = [
  [0, BODY_R - 3],
  [HEEL * 0.5, BODY_R - 0.9, 1],
  [HEEL, BODY_R, 1],
  [NECK_S - 4, outerR(NECK_S - 4)],
  [NECK_S + 2, NECK_R, 1],
  [LIP_S, NECK_R],
  [LIP_S, LIP_R],
  [TOP_S, LIP_R],
]
const flaskMeridian = [[0, 0], ...flaskProfile, [TOP_S, NECK_R - GLASS]]

function glassBack() {
  const shape = G.outlineOf(flaskMeridian, FLASK, P, { smooth: false })
  // The far wall's inner limb, seen through the glass.
  const inside = G.arcOf(FLASK, TOP_S, NECK_R - GLASS, P, { inward: true, least: -1 })
  return `<g class="still-glass"><path class="still-glass-body" d="${shape.fill}"/>${L(inside, { tone: 'faint' })}</g>`
}

// The graduations, printed on the near side: a short mark per vnode, longer every fifth.
function graduations() {
  const out = []
  GRADS.forEach((s, i) => {
    const major = (i + 1) % 5 === 0 || i + 1 === VNODES
    const span = major ? 0.42 : 0.24
    out.push(
      L(
        G.arcOf(FLASK, s, outerR(s) + 0.1, P, {
          slope: coneSlope,
          from: facing - 0.15,
          to: facing - 0.15 + span,
        }),
        { tone: major ? 'mid' : 'lo', free: true },
      ),
    )
  })
  return out.join('')
}

function glassFront() {
  const shape = G.outlineOf(flaskMeridian, FLASK, P, { smooth: false })
  const out = [graduations()]
  // Shine: two streaks down the cone where it faces the light, fading at both ends.
  for (const [da, s0, s1] of [
    [-0.55, 12, 64],
    [-0.42, 30, 56],
  ]) {
    const pts = []
    for (let s = s0; s <= s1; s += 2) pts.push(at(G.pointOf(FLASK, s, outerR(s), facing + da)))
    out.push(k.fadeLineSvg(pts, { fade: [16, 16], tone: 'hi', className: 'still-shine' }))
  }
  out.push(L(G.arcOf(FLASK, LIP_S, LIP_R, P), { tone: 'faint' }))
  out.push(L(G.arcOf(FLASK, NECK_S + 2, NECK_R, P), { tone: 'faint' }))
  out.push(L(shape.outline, { tone: 'hi', className: 'still-glass-edge' }))
  return `<g class="still-glass">${out.join('')}</g>`
}

// The liquid at a level. The body is convex, so its picture is the hull of its cross-sections:
// the page draws it from these numbers rather than shipping a frame per level.
const LIQUID_IN = 0.3
const hullOf = (pts) => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo = []
  const hi = []
  for (const q of p) {
    while (lo.length > 1 && cross(lo.at(-2), lo.at(-1), q) <= 0) lo.pop()
    lo.push(q)
  }
  for (const q of p.reverse()) {
    while (hi.length > 1 && cross(hi.at(-2), hi.at(-1), q) <= 0) hi.pop()
    hi.push(q)
  }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)]
}
const ellipse = (s, r, n = 48) =>
  Array.from({ length: n }, (_, i) => at(G.pointOf(FLASK, s, r, (i / n) * Math.PI * 2)))
const pathOf = (pts) => 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z'
function liquidAt(level) {
  if (level < 0.3) return ''
  const sections = [0.9, HEEL * 0.5, HEEL, level].filter((s) => s <= level)
  const body = hullOf(sections.flatMap((s) => ellipse(s, innerR(s) - LIQUID_IN)))
  const top = ellipse(level, innerR(level) - LIQUID_IN)
  return `<path class="still-liquid" d="${pathOf(body)}"/><path class="still-liquid-top" d="${pathOf(top)}"/>`
}

// ---- The .vue reservoir, its tap and the delivery tube into the neck ----
const RESF = up([RES[0], RES[1], RES_Z])
const COCK_Z = RES_Z - 12
// The body is drawn in two lengths so the clamp ring sits around it: below, the ring, above.
const RES_PROFILE = [
  [0, 3.2],
  [3, 3.2],
  [3, 6],
  [9, 14, 1],
  [12, RES_R],
  [56, RES_R],
  [59, 15, 1],
  [62, 10, 1],
  [63, 8],
  [67, 8],
]
const RES_CLAMP_S = 34
const RES_CLAMP_H = 5
const cut = (from, to) => {
  const r = (s) => (s <= 12 || s >= 56 ? null : RES_R)
  const inside = RES_PROFILE.filter(([s]) => s > from && s < to)
  return [...(from > 0 ? [[from, r(from)]] : []), ...inside, ...(to < 67 ? [[to, r(to)]] : [])]
}
function reservoirLow() {
  const out = [S(G.solidOf(cut(0, RES_CLAMP_S), RESF, P), { tone: 'mid' })]
  out.push(L(G.arcOf(RESF, 22, RES_R, P), { tone: 'faint' }))
  out.push(
    D(G.dotsOf(RESF, 17, RES_R + 0.2, 20, P, { fade: [0.05, 0.4] }), { size: 0.4, tone: 'lo' }),
  )
  // The stem down to the tap.
  out.push(S(G.disc(-9, 0, 2.6, RESF, P), { tone: 'mid' }))
  return out.join('')
}
function reservoirHigh() {
  const out = [S(G.solidOf(cut(RES_CLAMP_S + RES_CLAMP_H, 67), RESF, P), { tone: 'mid' })]
  out.push(L(G.arcOf(RESF, 50, RES_R, P), { tone: 'faint' }))
  // The cap and its knurl.
  out.push(S(G.disc(67, 72, 10, RESF, P, { bevel: 0.5 }), { tone: 'mid' }))
  out.push(k.fadedSvg(G.ribsOf(RESF, 67, 72, 10, 40, P, { fade: [0.05, 0.5] }), { tone: 'lo' }))
  out.push(
    k.faceTextSvg(k.topMatrix([RES[0], RES[1] + 1.5], RES_Z + 72, P, 'x'), '.vue', {
      size: 4.2,
      tone: 'mid',
      anchor: 'middle',
    }),
  )
  return out.join('')
}

function cock(open) {
  const out = []
  const B = G.frameAlong([RES[0], RES[1] - 8, COCK_Z], [0, 1, 0])
  out.push(
    S(
      G.solidOf(
        [
          [0, 3],
          [2, 4.2, 1],
          [14, 4.2, 1],
          [16, 3],
        ],
        B,
        P,
      ),
      { tone: 'mid' },
    ),
  )
  out.push(S(G.disc(16, 18, 2, B, P), { tone: 'mid' }))
  // The key: a paddle on the near end, along the tube when open, across it when shut.
  const hub = [RES[0], RES[1] + 10, COCK_Z]
  const dir = open ? [0, 0, 1] : [1, 0, 0]
  const K = G.frameOf(hub, [0, 1, 0], dir, G.cross3([0, 1, 0], dir))
  out.push(S(G.prismOf(K, G.stadium(3.2, 2.2, 9), 0, 2, P), { tone: 'mid' }))
  out.push(D([at(hub)], { size: 0.5 }))
  return out.join('')
}

const STEM_TIP = [AXIS[0] - 4.5, AXIS[1], FLASK_Z + NECK_S + 6]
const deliveryRoute = G.fillet(
  [
    [RES[0], RES[1], COCK_Z - 4.4],
    [RES[0], RES[1], COCK_Z - 16],
    [AXIS[0] - 4.5, AXIS[1], COCK_Z - 16],
    STEM_TIP,
  ],
  9,
  10,
)
function delivery() {
  const out = []
  for (const piece of tubePieces(deliveryRoute, 2.1, P, { maxLength: 400 }))
    out.push(tubeSvg(piece, { tone: 'hi' }))
  return `<g class="still-glass still-tube">${out.join('')}</g>`
}

// ---- Assemble ----
// The point on a collar's rim that faces the rod.
const toward = ([x, y], r, z) => {
  const a = Math.atan2(ROD[1] - y, ROD[0] - x)
  return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]
}
const NECK_CLAMP_Z = FLASK_Z + 74
const RES_CLAMP_Z = RES_Z + RES_CLAMP_S
const back = [
  plate(),
  legs('back'),
  rod(),
  bossHead(NECK_CLAMP_Z - 4),
  bossHead(RES_CLAMP_Z - 4),
  arm([ROD[0] + 8, ROD[1] + 2, NECK_CLAMP_Z + 3], toward(AXIS, NECK_R + 3.4, NECK_CLAMP_Z + 3)),
  arm([ROD[0] + 8, ROD[1] + 2, RES_CLAMP_Z + 2.5], toward(RES, RES_R + 3.4, RES_CLAMP_Z + 2.5)),
  gasLine(),
  burner(),
].join('')
const over = [gauze(), legs('front')].join('')

const mid = [glassBack()].join('')
const front = [
  glassFront(),
  collar(
    AXIS[0],
    AXIS[1],
    NECK_CLAMP_Z,
    NECK_R + 0.2,
    NECK_R + 3.4,
    6,
    [ROD[0] - AXIS[0], ROD[1] - AXIS[1]],
    true,
  ),
  reservoirLow(),
  collar(RES[0], RES[1], RES_CLAMP_Z, RES_R + 0.2, RES_R + 3.4, RES_CLAMP_H, [
    ROD[0] - RES[0],
    ROD[1] - RES[1],
  ]),
  reservoirHigh(),
].join('')
const tube = delivery()

// Frames of liquid: four per vnode.
const STEPS = VNODES * 4

const vec = (d) => {
  const o = at([0, 0, 0])
  const p = at(d)
  return [+(p[0] - o[0]).toFixed(4), +(p[1] - o[1]).toFixed(4)]
}
const scr = (p) => at(p).map((v) => +v.toFixed(2))
const surfaces = Array.from({ length: STEPS + 1 }, (_, i) => {
  const s = levelOf((i / STEPS) * VNODES)
  return [+s.toFixed(3), +(innerR(s) - LIQUID_IN).toFixed(3)]
})

const art = {
  width: WIDTH,
  height: HEIGHT,
  vnodes: VNODES,
  steps: STEPS,
  back,
  over,
  mid,
  tube,
  front,
  heel: [0.9, HEEL * 0.5, HEEL].map((s) => [s, +(innerR(s) - LIQUID_IN).toFixed(3)]),
  surfaces,
  cock: { open: cock(true), shut: cock(false) },
  knob: { on: knobMark(true), off: knobMark(false) },
  origin: scr([0, 0, 0]),
  axis: [AXIS[0], AXIS[1], FLASK_Z],
  facing: +facing.toFixed(4),
  ex: vec([1, 0, 0]),
  ey: vec([0, 1, 0]),
  ez: vec([0, 0, 1]),
  world: {
    burner: [AXIS[0], AXIS[1], BURNER_TOP],
    port: 4,
    gauze: GAUZE_Z,
    mouth: FLASK_Z + TOP_S,
    neck: NECK_R - GLASS,
    stem: STEM_TIP,
  },
  flame: scr([AXIS[0], AXIS[1], BURNER_TOP]),
  gauze: scr([AXIS[0], AXIS[1], GAUZE_Z]),
  mouth: scr([AXIS[0], AXIS[1], FLASK_Z + TOP_S]),
  stem: scr(STEM_TIP),
  bottom: scr([AXIS[0], AXIS[1], FLASK_Z + 1]),
  scale: +G.scaleOf(P).toFixed(4),
}

writeFileSync(
  OUT,
  `// Generated by docs/scripts/anatomy/build-still.mjs. Don't edit.\nexport const STILL = ${JSON.stringify(art)} as const\n`,
)
if (process.argv.includes('--preview')) {
  const css = (await import('node:fs')).readFileSync(join(HERE, 'iso.css'), 'utf8')
  const theme = process.argv.includes('--light') ? 'light' : 'dark'
  const page = `<!doctype html><meta charset="utf-8"><style>${css}
  body{margin:0;background:var(--anatomy-page)} svg{display:block;width:${WIDTH * 2}px;height:auto}
  .still-liquid{fill:var(--anatomy-hi);opacity:.35}.still-liquid-top{fill:var(--anatomy-hi);opacity:.55}
  .still-glass-body{fill:var(--anatomy-paper);opacity:.25}</style>
  <body class="iso" data-theme="${theme}"><svg viewBox="0 0 ${WIDTH} ${HEIGHT}">${back}${over}${mid}${liquidAt(levelOf(VNODES))}${tube}${front}${art.cock.open}<path class="iso-line" d="${art.knob.off}"/></svg>`
  writeFileSync(process.argv[process.argv.indexOf('--preview') + 1], page)
}
execFileSync('npx', ['oxfmt', OUT], { stdio: 'ignore' })
console.log('wrote', OUT, Math.round(JSON.stringify(art).length / 1024), 'KB')
