// Sinh bộ ảnh thể thao cho Sportigo dưới dạng WebP nén, lưu cục bộ trong src/assets/img.
// Mỗi cảnh được dựng bằng SVG (hình học sân bãi, ánh sáng, hạt nhiễu, vận động viên dạng pictogram)
// rồi mã hóa bằng sharp. Chạy lại: `npm run images`.
import sharp from 'sharp'
import { mkdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'img')

// ---------- primitives ----------
const grain = (id, opacity = 0.09, freq = 0.9) => `
  <filter id="${id}" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="7" stitchTiles="stitch"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="${opacity}"/></feComponentTransfer>
  </filter>`

const blur = (id, s) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${s}"/></filter>`

/**
 * Vận động viên dạng pictogram: đầu tròn + thân, tay, chân là nét dày bo tròn.
 * pose: tọa độ khớp trong hệ 100 đơn vị, được scale và đặt tại (x, y).
 */
function athlete(pose, { x, y, s = 1, color = '#121b2e', flip = false, opacity = 1, filter = '' }) {
  const t = (p) => `${(flip ? -p[0] : p[0]) * s + x},${p[1] * s + y}`
  const line = (a, b, w) => `<path d="M${t(a)} L${t(b)}" stroke="${color}" stroke-width="${w * s}" stroke-linecap="round" fill="none"/>`
  const limb = (a, b, c, w) => `<path d="M${t(a)} L${t(b)} L${t(c)}" stroke="${color}" stroke-width="${w * s}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
  const head = `<circle cx="${(flip ? -pose.head[0] : pose.head[0]) * s + x}" cy="${pose.head[1] * s + y}" r="${7.2 * s}" fill="${color}"/>`
  return `<g opacity="${opacity}" ${filter ? `filter="url(#${filter})"` : ''}>
    ${limb(pose.neck, pose.lElbow, pose.lHand, 7.5)}
    ${limb(pose.hip, pose.lKnee, pose.lFoot, 9.5)}
    ${line(pose.neck, pose.hip, 15)}
    ${limb(pose.hip, pose.rKnee, pose.rFoot, 9.5)}
    ${limb(pose.neck, pose.rElbow, pose.rHand, 7.5)}
    ${head}
  </g>`
}

const POSES = {
  sprint: { head: [6, -50], neck: [2, -40], hip: [-6, -8], lElbow: [-14, -26], lHand: [-8, -12], rElbow: [16, -30], rHand: [24, -44], lKnee: [14, 8], lFoot: [6, 30], rKnee: [-20, 10], rFoot: [-36, 2] },
  serve: { head: [0, -52], neck: [0, -42], hip: [-2, -8], lElbow: [-12, -58], lHand: [-10, -74], rElbow: [18, -50], rHand: [26, -70], lKnee: [-10, 12], lFoot: [-14, 34], rKnee: [8, 12], rFoot: [16, 34] },
  dunk: { head: [4, -54], neck: [2, -44], hip: [0, -10], lElbow: [-8, -62], lHand: [-2, -80], rElbow: [14, -60], rHand: [18, -80], lKnee: [-12, 6], lFoot: [-4, 26], rKnee: [14, 4], rFoot: [6, 24] },
  swim: { head: [40, -6], neck: [30, -4], hip: [-4, 0], lElbow: [44, -20], lHand: [60, -14], rElbow: [16, 10], rHand: [4, 18], lKnee: [-22, -4], lFoot: [-40, -8], rKnee: [-22, 6], rFoot: [-40, 10] },
  yoga: { head: [0, -56], neck: [0, -46], hip: [0, -12], lElbow: [-6, -66], lHand: [0, -80], rElbow: [6, -66], rHand: [0, -80], lKnee: [-18, -2], lFoot: [-2, -6], rKnee: [2, 12], rFoot: [2, 34] },
  box: { head: [8, -50], neck: [4, -40], hip: [-4, -8], lElbow: [18, -30], lHand: [34, -40], rElbow: [6, -24], rHand: [16, -36], lKnee: [8, 12], lFoot: [14, 34], rKnee: [-14, 10], rFoot: [-22, 32] },
  lift: { head: [0, -50], neck: [0, -40], hip: [0, -6], lElbow: [-16, -50], lHand: [-24, -66], rElbow: [16, -50], rHand: [24, -66], lKnee: [-14, 12], lFoot: [-16, 34], rKnee: [14, 12], rFoot: [16, 34] },
  smash: { head: [-4, -52], neck: [-2, -42], hip: [4, -10], lElbow: [-18, -40], lHand: [-26, -28], rElbow: [8, -60], rHand: [20, -76], lKnee: [-6, 10], lFoot: [-14, 32], rKnee: [16, 4], rFoot: [24, 22] },
  kick: { head: [-6, -50], neck: [-4, -40], hip: [0, -8], lElbow: [-20, -32], lHand: [-28, -20], rElbow: [12, -34], rHand: [24, -28], lKnee: [-4, 14], lFoot: [-8, 36], rKnee: [18, -2], rFoot: [38, -10] },
  stand: { head: [0, -54], neck: [0, -44], hip: [0, -8], lElbow: [-10, -26], lHand: [-12, -8], rElbow: [10, -26], rHand: [12, -8], lKnee: [-6, 14], lFoot: [-8, 36], rKnee: [6, 14], rFoot: [8, 36] },
}

const svg = (w, h, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>${grain('grain')}${defs}</defs>
  ${body}
  <rect width="${w}" height="${h}" filter="url(#grain)" opacity="1"/>
</svg>`

const glow = (cx, cy, r, color, o = 0.55) =>
  `<radialGradient id="g${cx}${cy}${r}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${color}" stop-opacity="${o}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>
   <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${cx}${cy}${r})"/>`

// ---------- scenes ----------
function poolScene(w, h, { swimmers = 2 } = {}) {
  const lanes = 8
  const laneH = h / lanes
  let lines = ''
  for (let i = 1; i < lanes; i++) {
    const y = i * laneH
    let floats = ''
    for (let x = 0; x < w; x += 26) floats += `<rect x="${x}" y="${y - 5}" width="18" height="10" rx="5" fill="${x % 104 < 52 ? '#f97316' : '#ffffff'}" opacity=".92"/>`
    lines += floats
  }
  let bottom = ''
  for (let i = 0; i < lanes; i++) bottom += `<rect x="${w * 0.06}" y="${i * laneH + laneH / 2 - 6}" width="${w * 0.88}" height="12" fill="#004ac6" opacity=".35"/>`
  const ripple = `<filter id="water"><feTurbulence type="turbulence" baseFrequency="0.008 0.03" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 -.2"/></filter>`
  let people = ''
  for (let i = 0; i < swimmers; i++) {
    const lane = [3, 5, 2, 6][i]
    const x = w * (0.62 - i * 0.18)
    const y = lane * laneH + laneH / 2
    people += `<ellipse cx="${x - 60}" cy="${y}" rx="${laneH * 1.6}" ry="${laneH * 0.32}" fill="#ffffff" opacity=".28" filter="url(#soft)"/>`
    people += athlete(POSES.swim, { x, y, s: laneH / 60, color: '#0b2a5c', opacity: 0.9 })
  }
  return svg(w, h,
    `<linearGradient id="pool" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset=".55" stop-color="#1d8fe0"/><stop offset="1" stop-color="#2563eb"/></linearGradient>${ripple}${blur('soft', 10)}`,
    `<rect width="${w}" height="${h}" fill="url(#pool)"/>${bottom}
     <rect width="${w}" height="${h}" filter="url(#water)" opacity=".55"/>
     ${people}${lines}
     ${glow(w * 0.8, h * 0.15, w * 0.45, '#ffffff', 0.45)}`)
}

function tennisScene(w, h) {
  const horizon = h * 0.34
  const vx = w * 0.56
  const persp = (u, v) => {
    // u: -1..1 ngang, v: 0 (xa) .. 1 (gần)
    const y = horizon + (h - horizon) * Math.pow(v, 1.15)
    const spread = 0.18 + v * 0.95
    return [vx + u * w * spread * 0.55, y]
  }
  const L = (a, b) => `<path d="M${persp(...a)} L${persp(...b)}" stroke="#fff" stroke-width="${3 + b[1] * 6}" stroke-linecap="round" opacity=".95"/>`
  const lines = [
    L([-1, 0.05], [-1, 1.05]), L([1, 0.05], [1, 1.05]), L([-0.78, 0.05], [-0.78, 1.05]), L([0.78, 0.05], [0.78, 1.05]),
    L([-1, 0.05], [1, 0.05]), L([-0.78, 0.42], [0.78, 0.42]), L([0, 0.42], [0, 0.82]), L([-0.78, 0.82], [0.78, 0.82]),
  ].join('')
  const netY = persp(0, 0.3)[1]
  const net = `<rect x="${persp(-1.15, 0.3)[0]}" y="${netY - 34}" width="${persp(1.15, 0.3)[0] - persp(-1.15, 0.3)[0]}" height="34" fill="url(#netp)" opacity=".85"/><rect x="${persp(-1.15, 0.3)[0]}" y="${netY - 37}" width="${persp(1.15, 0.3)[0] - persp(-1.15, 0.3)[0]}" height="5" fill="#fff"/>`
  const court = `<path d="M${persp(-1.6, 0)} L${persp(1.6, 0)} L${persp(1.8, 1.1)} L${persp(-1.8, 1.1)} Z" fill="url(#court)"/>`
  return svg(w, h,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6ff"/><stop offset="1" stop-color="#eaf6ff"/></linearGradient>
     <linearGradient id="court" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1e4fc7"/></linearGradient>
     <linearGradient id="surround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d9a2a"/><stop offset="1" stop-color="#2f6f19"/></linearGradient>
     <pattern id="netp" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0L8 8M8 0L0 8" stroke="#121b2e" stroke-width="1"/></pattern>
     ${blur('mb', 6)}${blur('far', 3)}`,
    `<rect width="${w}" height="${h}" fill="url(#sky)"/>
     ${glow(w * 0.18, h * 0.12, w * 0.4, '#ffffff', 0.9)}
     <rect y="${horizon - h * 0.08}" width="${w}" height="${h * 0.1}" fill="#1f5b9e" opacity=".85"/>
     <rect y="${horizon}" width="${w}" height="${h - horizon}" fill="url(#surround)"/>
     ${court}${lines}${net}
     ${athlete(POSES.serve, { x: persp(-0.35, 0.12)[0], y: persp(-0.35, 0.12)[1] - 30, s: 0.9, color: '#0b1a3a', filter: 'far' })}
     ${athlete(POSES.smash, { x: w * 0.3, y: h * 0.78, s: h / 260, color: '#121b2e' })}
     <ellipse cx="${w * 0.3}" cy="${h * 0.78 + (h / 260) * 36}" rx="${h * 0.1}" ry="${h * 0.018}" fill="#000" opacity=".25"/>
     <path d="M${w * 0.5} ${h * 0.36} L${w * 0.66} ${h * 0.3}" stroke="#d9f99d" stroke-width="16" stroke-linecap="round" opacity=".55" filter="url(#mb)"/>
     <circle cx="${w * 0.67}" cy="${h * 0.296}" r="13" fill="#d9f99d"/><path d="M${w * 0.67 - 10} ${h * 0.296 - 6} q10 8 20 0" stroke="#fff" stroke-width="2" fill="none"/>`)
}

function basketballScene(w, h) {
  let planks = ''
  for (let i = 0; i < 26; i++) {
    const y = h * 0.52 + i * i * 1.7
    planks += `<path d="M0 ${y} L${w} ${y}" stroke="#8a4b16" stroke-width="${1 + i * 0.12}" opacity=".35"/>`
  }
  return svg(w, h,
    `<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8f1ff"/><stop offset="1" stop-color="#c9dcfb"/></linearGradient>
     <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9a55f"/><stop offset="1" stop-color="#c26f2a"/></linearGradient>
     <radialGradient id="ball" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#fdba74"/><stop offset=".6" stop-color="#f97316"/><stop offset="1" stop-color="#c2410c"/></radialGradient>
     ${blur('soft', 14)}`,
    `<rect width="${w}" height="${h}" fill="url(#wall)"/>
     ${[0.12, 0.32, 0.52, 0.72, 0.92].map((p) => `<rect x="${w * p - 40}" y="0" width="80" height="${h * 0.06}" fill="#fff" opacity=".9"/>${glow(w * p, h * 0.04, w * 0.14, '#ffffff', 0.85)}`).join('')}
     <rect y="${h * 0.52}" width="${w}" height="${h * 0.48}" fill="url(#floor)"/>${planks}
     <ellipse cx="${w * 0.5}" cy="${h * 0.86}" rx="${w * 0.55}" ry="${h * 0.28}" fill="none" stroke="#fff" stroke-width="7" opacity=".9"/>
     <path d="M0 ${h * 0.6} L${w} ${h * 0.6}" stroke="#2563eb" stroke-width="10" opacity=".8"/>
     <rect x="${w * 0.72}" y="${h * 0.14}" width="${w * 0.17}" height="${h * 0.2}" rx="6" fill="#ffffff" stroke="#121b2e" stroke-width="6"/>
     <rect x="${w * 0.775}" y="${h * 0.22}" width="${w * 0.06}" height="${h * 0.07}" fill="none" stroke="#f97316" stroke-width="6"/>
     <ellipse cx="${w * 0.805}" cy="${h * 0.345}" rx="${w * 0.045}" ry="${h * 0.012}" fill="none" stroke="#f97316" stroke-width="7"/>
     <path d="M${w * 0.762} ${h * 0.35} L${w * 0.78} ${h * 0.43} L${w * 0.83} ${h * 0.43} L${w * 0.848} ${h * 0.35}" fill="none" stroke="#fff" stroke-width="3" opacity=".9"/>
     <ellipse cx="${w * 0.6}" cy="${h * 0.9}" rx="${h * 0.14}" ry="${h * 0.025}" fill="#000" opacity=".22" filter="url(#soft)"/>
     ${athlete(POSES.dunk, { x: w * 0.62, y: h * 0.6, s: h / 230, color: '#121b2e' })}
     <circle cx="${w * 0.7}" cy="${h * 0.24}" r="${h * 0.045}" fill="url(#ball)"/>
     <path d="M${w * 0.7 - h * 0.045} ${h * 0.24} H${w * 0.7 + h * 0.045} M${w * 0.7} ${h * 0.24 - h * 0.045} V${h * 0.24 + h * 0.045}" stroke="#7c2d12" stroke-width="3"/>`)
}

function trackScene(w, h) {
  const lanes = 8
  let laneLines = ''
  for (let i = 0; i <= lanes; i++) {
    const y0 = h * 0.42 + i * (h * 0.075) * (1 + i * 0.08)
    laneLines += `<path d="M-50 ${y0 + 120} C ${w * 0.35} ${y0 - 40}, ${w * 0.7} ${y0 - 70}, ${w + 50} ${y0 - 10}" stroke="#fff" stroke-width="${3 + i * 0.7}" fill="none" opacity=".92"/>`
  }
  return svg(w, h,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc8ff"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient>
     <linearGradient id="track" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2562c"/><stop offset="1" stop-color="#b8361a"/></linearGradient>
     ${blur('mb', 5)}${blur('soft', 12)}`,
    `<rect width="${w}" height="${h}" fill="url(#sky)"/>
     ${glow(w * 0.82, h * 0.1, w * 0.35, '#fff7d6', 0.95)}
     <path d="M0 ${h * 0.36} L${w} ${h * 0.3} L${w} ${h * 0.4} L0 ${h * 0.46} Z" fill="#2f6f19"/>
     <path d="M0 ${h * 0.3} Q ${w * 0.5} ${h * 0.18} ${w} ${h * 0.24} L${w} ${h * 0.31} L0 ${h * 0.37} Z" fill="#1e3a8a" opacity=".85"/>
     <path d="M-50 ${h * 0.5} C ${w * 0.35} ${h * 0.36}, ${w * 0.7} ${h * 0.33}, ${w + 50} ${h * 0.4} L${w + 50} ${h} L-50 ${h} Z" fill="url(#track)"/>
     ${laneLines}
     <ellipse cx="${w * 0.44}" cy="${h * 0.88}" rx="${h * 0.16}" ry="${h * 0.025}" fill="#000" opacity=".25" filter="url(#soft)"/>
     ${[0.2, 0.28, 0.36].map((d, i) => `<g opacity="${0.18 - i * 0.05}">${athlete(POSES.sprint, { x: w * (0.44 - d * 0.35), y: h * 0.72, s: h / 230, color: '#121b2e', filter: 'mb' })}</g>`).join('')}
     ${athlete(POSES.sprint, { x: w * 0.44, y: h * 0.72, s: h / 230, color: '#121b2e' })}
     ${athlete(POSES.sprint, { x: w * 0.72, y: h * 0.5, s: h / 420, color: '#1e293b', opacity: 0.8 })}`)
}

function gymScene(w, h) {
  const plate = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.22}" fill="#e2e8f0"/>`
  return svg(w, h,
    `<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset="1" stop-color="#dbe7fb"/></linearGradient>
     <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#334155"/><stop offset="1" stop-color="#1e293b"/></linearGradient>${blur('soft', 12)}`,
    `<rect width="${w}" height="${h}" fill="url(#wall)"/>
     ${[0.1, 0.3, 0.5, 0.7, 0.9].map((p) => `<rect x="${w * p - w * 0.07}" y="${h * 0.08}" width="${w * 0.14}" height="${h * 0.36}" rx="10" fill="#bfdbfe" opacity=".55"/>`).join('')}
     ${glow(w * 0.5, h * 0.2, w * 0.5, '#ffffff', 0.9)}
     <rect y="${h * 0.66}" width="${w}" height="${h * 0.34}" fill="url(#floor)"/>
     <rect y="${h * 0.66}" width="${w}" height="8" fill="#84cc16"/>
     <ellipse cx="${w * 0.5}" cy="${h * 0.88}" rx="${h * 0.22}" ry="${h * 0.03}" fill="#000" opacity=".35" filter="url(#soft)"/>
     ${athlete(POSES.lift, { x: w * 0.5, y: h * 0.72, s: h / 230, color: '#121b2e' })}
     <rect x="${w * 0.5 - h * 0.32}" y="${h * 0.42}" width="${h * 0.64}" height="10" rx="5" fill="#94a3b8"/>
     ${plate(w * 0.5 - h * 0.28, h * 0.425, h * 0.085, '#2563eb')}${plate(w * 0.5 + h * 0.28, h * 0.425, h * 0.085, '#2563eb')}
     ${plate(w * 0.5 - h * 0.24, h * 0.425, h * 0.06, '#121b2e')}${plate(w * 0.5 + h * 0.24, h * 0.425, h * 0.06, '#121b2e')}
     ${[0.12, 0.2, 0.8, 0.88].map((p, i) => `<rect x="${w * p - 14}" y="${h * 0.6}" width="28" height="${h * 0.06}" rx="6" fill="${i % 2 ? '#f97316' : '#38bdf8'}"/>`).join('')}`)
}

function yogaScene(w, h) {
  return svg(w, h,
    `<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff7ed"/><stop offset="1" stop-color="#fde7cf"/></linearGradient>
     <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8c9a0"/><stop offset="1" stop-color="#c99d6b"/></linearGradient>${blur('soft', 16)}`,
    `<rect width="${w}" height="${h}" fill="url(#wall)"/>
     <rect x="${w * 0.08}" y="${h * 0.08}" width="${w * 0.36}" height="${h * 0.5}" rx="8" fill="#bae6fd" opacity=".75"/>
     <rect x="${w * 0.08}" y="${h * 0.08}" width="${w * 0.36}" height="${h * 0.5}" rx="8" fill="none" stroke="#fff" stroke-width="10"/>
     <path d="M${w * 0.26} ${h * 0.08} V${h * 0.58} M${w * 0.08} ${h * 0.33} H${w * 0.44}" stroke="#fff" stroke-width="8"/>
     ${glow(w * 0.26, h * 0.35, w * 0.45, '#fff3d6', 0.9)}
     <path d="M${w * 0.84} ${h * 0.64} c -30 -120 40 -160 10 -260 c 50 60 40 140 -10 260 z" fill="#4d7c0f" opacity=".85"/>
     <rect x="${w * 0.8}" y="${h * 0.6}" width="${w * 0.08}" height="${h * 0.08}" rx="6" fill="#f8fafc"/>
     <rect y="${h * 0.66}" width="${w}" height="${h * 0.34}" fill="url(#floor)"/>
     <path d="M${w * 0.3} ${h * 0.84} L${w * 0.72} ${h * 0.84} L${w * 0.76} ${h * 0.9} L${w * 0.26} ${h * 0.9} Z" fill="#84cc16"/>
     <ellipse cx="${w * 0.52}" cy="${h * 0.86}" rx="${h * 0.12}" ry="${h * 0.02}" fill="#000" opacity=".2" filter="url(#soft)"/>
     ${athlete(POSES.yoga, { x: w * 0.52, y: h * 0.7, s: h / 240, color: '#121b2e' })}`)
}

function boxingScene(w, h) {
  return svg(w, h,
    `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#2563eb"/></linearGradient>
     <linearGradient id="canvas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2e8f0"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient>${blur('soft', 14)}`,
    `<rect width="${w}" height="${h}" fill="url(#bg)"/>
     ${glow(w * 0.5, 0, w * 0.6, '#ffffff', 0.7)}
     <path d="M0 ${h * 0.7} L${w} ${h * 0.7} L${w} ${h} L0 ${h} Z" fill="url(#canvas)"/>
     ${[0.38, 0.48, 0.58].map((p, i) => `<path d="M0 ${h * p} Q ${w * 0.5} ${h * p + 18} ${w} ${h * p}" stroke="${['#f97316', '#ffffff', '#38bdf8'][i]}" stroke-width="10" fill="none"/>`).join('')}
     <rect x="${w * 0.06}" y="${h * 0.3}" width="22" height="${h * 0.42}" fill="#121b2e"/><rect x="${w * 0.94 - 22}" y="${h * 0.3}" width="22" height="${h * 0.42}" fill="#121b2e"/>
     <ellipse cx="${w * 0.5}" cy="${h * 0.86}" rx="${h * 0.2}" ry="${h * 0.025}" fill="#000" opacity=".3" filter="url(#soft)"/>
     ${athlete(POSES.box, { x: w * 0.38, y: h * 0.7, s: h / 240, color: '#121b2e' })}
     ${athlete(POSES.box, { x: w * 0.64, y: h * 0.7, s: h / 240, color: '#7c2d12', flip: true })}
     <circle cx="${w * 0.38 + 34 * (h / 240)}" cy="${h * 0.7 - 40 * (h / 240)}" r="${h * 0.028}" fill="#f97316"/>
     <circle cx="${w * 0.64 - 34 * (h / 240)}" cy="${h * 0.7 - 40 * (h / 240)}" r="${h * 0.028}" fill="#38bdf8"/>`)
}

function badmintonScene(w, h) {
  return svg(w, h,
    `<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dbeafe"/><stop offset="1" stop-color="#eff6ff"/></linearGradient>
     <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16a34a"/><stop offset="1" stop-color="#15803d"/></linearGradient>
     <pattern id="netp" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 0L10 10M10 0L0 10" stroke="#121b2e" stroke-width="1.2"/></pattern>${blur('soft', 12)}`,
    `<rect width="${w}" height="${h}" fill="url(#wall)"/>
     ${glow(w * 0.3, h * 0.05, w * 0.4, '#ffffff', 0.95)}
     <rect y="${h * 0.62}" width="${w}" height="${h * 0.38}" fill="url(#floor)"/>
     <path d="M${w * 0.05} ${h * 0.95} L${w * 0.2} ${h * 0.64} L${w * 0.8} ${h * 0.64} L${w * 0.95} ${h * 0.95}" stroke="#fff" stroke-width="6" fill="none"/>
     <path d="M${w * 0.125} ${h * 0.8} L${w * 0.875} ${h * 0.8}" stroke="#fff" stroke-width="5"/>
     <rect x="${w * 0.1}" y="${h * 0.48}" width="${w * 0.8}" height="${h * 0.1}" fill="url(#netp)"/><rect x="${w * 0.1}" y="${h * 0.475}" width="${w * 0.8}" height="7" fill="#fff"/>
     <rect x="${w * 0.1 - 6}" y="${h * 0.47}" width="10" height="${h * 0.2}" fill="#121b2e"/><rect x="${w * 0.9 - 4}" y="${h * 0.47}" width="10" height="${h * 0.2}" fill="#121b2e"/>
     <ellipse cx="${w * 0.42}" cy="${h * 0.93}" rx="${h * 0.14}" ry="${h * 0.02}" fill="#000" opacity=".25" filter="url(#soft)"/>
     ${athlete(POSES.smash, { x: w * 0.42, y: h * 0.8, s: h / 250, color: '#121b2e' })}
     <path d="M${w * 0.62} ${h * 0.22} l14 -26 l10 6 z" fill="#ffffff" stroke="#94a3b8"/><circle cx="${w * 0.62}" cy="${h * 0.22}" r="6" fill="#f97316"/>`)
}

function footballScene(w, h) {
  let stripes = ''
  for (let i = 0; i < 10; i++) stripes += `<path d="M${-w * 0.2 + i * w * 0.16} ${h} L${w * 0.2 + i * w * 0.12} ${h * 0.4} L${w * 0.26 + i * w * 0.12} ${h * 0.4} L${-w * 0.12 + i * w * 0.16} ${h} Z" fill="#000" opacity="${i % 2 ? 0.06 : 0}"/>`
  return svg(w, h,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#dbeafe"/></linearGradient>
     <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#65a30d"/><stop offset="1" stop-color="#3f6212"/></linearGradient>${blur('soft', 12)}`,
    `<rect width="${w}" height="${h}" fill="url(#sky)"/>${glow(w * 0.75, h * 0.1, w * 0.4, '#ffffff', 0.9)}
     <rect y="${h * 0.3}" width="${w}" height="${h * 0.12}" fill="#1e3a8a" opacity=".8"/>
     <rect y="${h * 0.4}" width="${w}" height="${h * 0.6}" fill="url(#grass)"/>${stripes}
     <ellipse cx="${w * 0.5}" cy="${h * 0.7}" rx="${w * 0.3}" ry="${h * 0.12}" fill="none" stroke="#fff" stroke-width="5" opacity=".85"/>
     <ellipse cx="${w * 0.45}" cy="${h * 0.9}" rx="${h * 0.14}" ry="${h * 0.02}" fill="#000" opacity=".25" filter="url(#soft)"/>
     ${athlete(POSES.kick, { x: w * 0.45, y: h * 0.78, s: h / 250, color: '#121b2e' })}
     <circle cx="${w * 0.6}" cy="${h * 0.72}" r="${h * 0.035}" fill="#fff" stroke="#121b2e" stroke-width="3"/>`)
}

function coachPortrait(w, h, { tone, accent, pose = 'stand' }) {
  return svg(w, h,
    `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tone[0]}"/><stop offset="1" stop-color="${tone[1]}"/></linearGradient>${blur('soft', 16)}`,
    `<rect width="${w}" height="${h}" fill="url(#bg)"/>
     ${glow(w * 0.3, h * 0.15, w * 0.8, '#ffffff', 0.55)}
     <circle cx="${w * 0.5}" cy="${h * 0.44}" r="${w * 0.36}" fill="${accent}" opacity=".9"/>
     <ellipse cx="${w * 0.5}" cy="${h * 0.95}" rx="${w * 0.3}" ry="${h * 0.03}" fill="#000" opacity=".2" filter="url(#soft)"/>
     ${athlete(POSES[pose], { x: w * 0.5, y: h * 0.74, s: h / 185, color: '#121b2e' })}`)
}

// ---------- catalog ----------
const jobs = [
  ['hero-swim', () => poolScene(1920, 1080, { swimmers: 3 }), 1920, 1080],
  ['hero-tennis', () => tennisScene(1920, 1080), 1920, 1080],
  ['hero-basketball', () => basketballScene(1920, 1080), 1920, 1080],
  ['hero-track', () => trackScene(1920, 1080), 1920, 1080],
  ['auth-track', () => trackScene(1200, 1500), 1200, 1500],
  ['auth-pool', () => poolScene(1200, 1500, { swimmers: 2 }), 1200, 1500],
  ['facility-pool', () => poolScene(900, 640, { swimmers: 1 }), 900, 640],
  ['facility-gym', () => gymScene(900, 640), 900, 640],
  ['facility-court', () => basketballScene(900, 640), 900, 640],
  ['facility-studio', () => yogaScene(900, 640), 900, 640],
  ['facility-tennis', () => tennisScene(900, 640), 900, 640],
  ['facility-boxing', () => boxingScene(900, 640), 900, 640],
  ['sport-swimming', () => poolScene(800, 560, { swimmers: 2 }), 800, 560],
  ['sport-tennis', () => tennisScene(800, 560), 800, 560],
  ['sport-basketball', () => basketballScene(800, 560), 800, 560],
  ['sport-running', () => trackScene(800, 560), 800, 560],
  ['sport-gym', () => gymScene(800, 560), 800, 560],
  ['sport-yoga', () => yogaScene(800, 560), 800, 560],
  ['sport-boxing', () => boxingScene(800, 560), 800, 560],
  ['sport-badminton', () => badmintonScene(800, 560), 800, 560],
  ['sport-football', () => footballScene(800, 560), 800, 560],
  ['coach-1', () => coachPortrait(600, 760, { tone: ['#dbeafe', '#bfdbfe'], accent: '#2563eb', pose: 'stand' }), 600, 760],
  ['coach-2', () => coachPortrait(600, 760, { tone: ['#ecfccb', '#d9f99d'], accent: '#84cc16', pose: 'lift' }), 600, 760],
  ['coach-3', () => coachPortrait(600, 760, { tone: ['#ffedd5', '#fed7aa'], accent: '#f97316', pose: 'box' }), 600, 760],
  ['coach-4', () => coachPortrait(600, 760, { tone: ['#e0f2fe', '#bae6fd'], accent: '#38bdf8', pose: 'serve' }), 600, 760],
  ['coach-5', () => coachPortrait(600, 760, { tone: ['#f1f5f9', '#e2e8f0'], accent: '#004ac6', pose: 'yoga' }), 600, 760],
  ['coach-6', () => coachPortrait(600, 760, { tone: ['#fef3c7', '#fde68a'], accent: '#f97316', pose: 'kick' }), 600, 760],
]

await mkdir(OUT, { recursive: true })
let total = 0
for (const [name, build, w, h] of jobs) {
  const file = join(OUT, `${name}.webp`)
  await sharp(Buffer.from(build()), { density: 72 }).resize(w, h).webp({ quality: 74, effort: 6, smartSubsample: true }).toFile(file)
  const { size } = await stat(file)
  total += size
  console.log(`${name}.webp  ${(size / 1024).toFixed(0)} KB`)
}
console.log(`\n${jobs.length} ảnh, tổng ${(total / 1024).toFixed(0)} KB → ${OUT}`)
