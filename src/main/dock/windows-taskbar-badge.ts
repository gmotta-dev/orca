import { nativeImage, type NativeImage } from 'electron'

const BADGE_SIZE = 32
const badgeCache = new Map<string, NativeImage>()

// Crisp 5x7 bitmap glyphs; scaled 2x -> 10x14, centered in 32x32 (exact 9px top/bottom margin).
const GLYPHS_5X7: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000']
}

function blendPixel(
  buf: Buffer,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha: number
): void {
  if (x < 0 || x >= BADGE_SIZE || y < 0 || y >= BADGE_SIZE || alpha <= 0) {
    return
  }
  const offset = (y * BADGE_SIZE + x) * 4
  const a = Math.min(1, Math.max(0, alpha))
  const inv = 1 - a
  // Electron nativeImage.createFromBitmap expects premultiplied BGRA on Windows.
  const prevB = buf[offset] ?? 0
  const prevG = buf[offset + 1] ?? 0
  const prevR = buf[offset + 2] ?? 0
  const prevA = (buf[offset + 3] ?? 0) / 255
  const outA = a + prevA * inv
  if (outA <= 0) {
    return
  }
  buf[offset] = Math.round(b * a + prevB * inv)
  buf[offset + 1] = Math.round(g * a + prevG * inv)
  buf[offset + 2] = Math.round(r * a + prevR * inv)
  buf[offset + 3] = Math.round(outA * 255)
}

function drawGlyph(
  buf: Buffer,
  char: string,
  originX: number,
  originY: number,
  scale: number
): void {
  const rows = GLYPHS_5X7[char]
  if (!rows) {
    return
  }
  for (let row = 0; row < rows.length; row += 1) {
    const line = rows[row]
    for (let col = 0; col < line.length; col += 1) {
      if (line[col] !== '1') {
        continue
      }
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          blendPixel(buf, originX + col * scale + dx, originY + row * scale + dy, 255, 255, 255, 1)
        }
      }
    }
  }
}

export function getWindowsTaskbarBadgeImage(count: number): NativeImage | null {
  if (count <= 0) {
    return null
  }
  const label = count > 9 ? '9+' : String(count)
  const cached = badgeCache.get(label)
  if (cached) {
    return cached
  }

  const buf = Buffer.alloc(BADGE_SIZE * BADGE_SIZE * 4)
  const center = (BADGE_SIZE - 1) / 2
  const outerR = 15.2
  const innerR = 13.4

  for (let y = 0; y < BADGE_SIZE; y += 1) {
    for (let x = 0; x < BADGE_SIZE; x += 1) {
      const dist = Math.hypot(x - center, y - center)
      if (dist <= outerR + 0.8) {
        const outerAlpha = Math.min(1, Math.max(0, outerR + 0.8 - dist))
        // Subtle dark outer ring keeps the badge crisp on light and dark Windows taskbars.
        blendPixel(buf, x, y, 12, 16, 24, outerAlpha * 0.92)
      }
      if (dist <= innerR + 0.7) {
        const innerAlpha = Math.min(1, Math.max(0, innerR + 0.7 - dist))
        blendPixel(buf, x, y, 239, 68, 68, innerAlpha)
      }
    }
  }

  const scale = 2
  const glyphW = 5 * scale
  const glyphH = 7 * scale
  const gap = 1
  const totalW = label.length * glyphW + (label.length - 1) * gap
  const startX = Math.round((BADGE_SIZE - totalW) / 2)
  const startY = Math.round((BADGE_SIZE - glyphH) / 2)

  for (let i = 0; i < label.length; i += 1) {
    drawGlyph(buf, label[i], startX + i * (glyphW + gap), startY, scale)
  }

  const image = nativeImage.createFromBitmap(buf, { width: BADGE_SIZE, height: BADGE_SIZE })
  badgeCache.set(label, image)
  return image
}
