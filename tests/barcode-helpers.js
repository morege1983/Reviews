const L = {
  0: '0001101', 1: '0011001', 2: '0010011', 3: '0111101', 4: '0100011',
  5: '0110001', 6: '0101111', 7: '0111011', 8: '0110111', 9: '0001011'
}
const G = Object.fromEntries(Object.entries(L).map(([d, p]) => [d, [...p].reverse().map(b => b === '0' ? '1' : '0').join('')]))
const R = Object.fromEntries(Object.entries(L).map(([d, p]) => [d, [...p].map(b => b === '0' ? '1' : '0').join('')]))
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

function checksum(digits) {
  let s = 0
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = 4 - w) s += digits[i] * w
  return (10 - (s % 10)) % 10
}
function withCheck(body) {
  const d = [...String(body)].map(Number)
  d.push(checksum(d))
  return d.join('')
}
function encodeEAN13(code) {
  const first = +code[0]
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (PAR[first][i - 1] === 'L' ? L : G)[code[i]]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += R[code[i]]
  return bits + '101'
}
function encodeEAN8(code) {
  let bits = '101'
  for (let i = 0; i < 4; i++) bits += L[code[i]]
  bits += '01010'
  for (let i = 4; i < 8; i++) bits += R[code[i]]
  return bits + '101'
}
function raster(bits, { scale = 3, height = 90, quiet = 12, padX = 24, padY = 24 } = {}) {
  const width = (bits.length + quiet * 2) * scale + padX * 2
  const heightPx = height + padY * 2
  const data = new Uint8ClampedArray(width * heightPx * 4)
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = 255 }
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') {
    for (let y = padY; y < padY + height; y++) for (let s = 0; s < scale; s++) {
      const x = padX + (quiet + i) * scale + s, k = (y * width + x) * 4
      data[k] = data[k + 1] = data[k + 2] = 0
    }
  }
  return { data, width, height: heightPx }
}
function rotate(img, deg) {
  const rad = deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad)
  const w = img.width, h = img.height
  const nw = Math.ceil(Math.abs(w * c) + Math.abs(h * s)), nh = Math.ceil(Math.abs(w * s) + Math.abs(h * c))
  const data = new Uint8ClampedArray(nw * nh * 4)
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = 255 }
  const cx = w / 2, cy = h / 2, ncx = nw / 2, ncy = nh / 2
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const dx = x - ncx, dy = y - ncy
    const sx = Math.round(c * dx + s * dy + cx), sy = Math.round(-s * dx + c * dy + cy)
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue
    const sk = (sy * w + sx) * 4, dk = (y * nw + x) * 4
    data[dk] = img.data[sk]; data[dk + 1] = img.data[sk + 1]; data[dk + 2] = img.data[sk + 2]
  }
  return { data, width: nw, height: nh }
}
function crc32(buf) {
  let c = ~0
  for (const x of buf) {
    c ^= x
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}
function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4)
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}
function toPng(img) {
  const { width, height, data } = img
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0
    Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1)
  }
  const zlib = require('zlib')
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}
function barcodeImage(code, opts) {
  const bits = code.length === 8 ? encodeEAN8(code) : encodeEAN13(code.length === 12 ? '0' + code : code)
  return raster(bits, opts)
}

module.exports = { withCheck, encodeEAN13, encodeEAN8, raster, rotate, toPng, barcodeImage }
