import { deflateSync } from "node:zlib"
import { mkdirSync, writeFileSync } from "node:fs"

function crc32(buffer) {
  let crc = ~0
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(body.length - 4)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function paint(x, y, size) {
  const nx = x / (size - 1)
  const ny = y / (size - 1)
  const inset = 0.08
  const radius = 0.18
  const dx = Math.max(inset - nx, 0, nx - (1 - inset))
  const dy = Math.max(inset - ny, 0, ny - (1 - inset))
  if (dx * dx + dy * dy > radius * radius && (nx < inset || nx > 1 - inset || ny < inset || ny > 1 - inset)) {
    return [0, 0, 0, 0]
  }
  const xArm = Math.abs((nx - 0.34) - (ny - 0.36)) < 0.035 || Math.abs((nx - 0.34) + (ny - 0.36)) < 0.035
  const inX = nx > 0.18 && nx < 0.5 && ny > 0.18 && ny < 0.52 && xArm
  const cx = nx - 0.68
  const cy = ny - 0.66
  const dist = Math.sqrt(cx * cx + cy * cy)
  const inO = dist < 0.16 && dist > 0.1
  if (inX) return [243, 236, 223, 255]
  if (inO) return [224, 122, 100, 255]
  return [29, 60, 90, 255]
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = paint(x, y, size)
      const index = row + 1 + x * 4
      raw[index] = r
      raw[index + 1] = g
      raw[index + 2] = b
      raw[index + 3] = a
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

mkdirSync(new URL("../public/icons/", import.meta.url), { recursive: true })
writeFileSync(new URL("../public/icons/icon-192.png", import.meta.url), png(192))
writeFileSync(new URL("../public/icons/icon-512.png", import.meta.url), png(512))
