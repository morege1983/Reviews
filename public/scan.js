// Cross-browser barcode scanner for SnagReview.
// iOS Safari does not expose BarcodeDetector, so this file always includes a
// built-in EAN-13 / UPC-A / EAN-8 decoder and uses the native API only when it works.
(() => {
const L = ['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112'].map(s => [...s].map(Number))
const PAR = ['000000','001011','001101','001110','010011','011001','011100','010101','010110','011010']
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']

function validCode(c) {
  if (!/^(\d{8}|\d{12,14})$/.test(c)) return false
  let s = 0
  for (let i = c.length - 2, w = 3; i >= 0; i--, w = 4 - w) s += c[i] * w
  return (10 - s % 10) % 10 === +c[c.length - 1]
}
function digitsOnly(v) { return String(v || '').replace(/\D/g, '') }
function normalizeCode(raw) {
  const c = digitsOnly(raw)
  if (validCode(c)) return c
  if (c.length === 12 && validCode('0' + c)) return c
  return ''
}
function digit(r, i, left) {
  const t = r[i] + r[i+1] + r[i+2] + r[i+3]
  if (!t) return null
  let best = null, err = 1.9
  for (let p = 0; p < (left ? 2 : 1); p++) for (let d = 0; d < 10; d++) {
    let e = 0
    for (let k = 0; k < 4; k++) e += Math.abs(r[i+k] * 7 / t - L[d][p ? 3 - k : k])
    if (e < err) { err = e; best = { d, p, t } }
  }
  return best
}
function tryAt(r, i, half) {
  const g = r[i] + r[i+1] + r[i+2], m = g / 3
  if (r[i-1] < m * 3 || Math.max(r[i], r[i+1], r[i+2]) > m * 2.2) return null
  let out = '', par = ''
  const side = (j, left) => {
    for (let n = 0; n < half; n++, j += 4) {
      const x = digit(r, j, left)
      if (!x || Math.abs(x.t / 7 - m) > m * 0.5) return false
      out += x.d; if (left) par += x.p
    }
    return true
  }
  if (!side(i + 3, true)) return null
  const c = i + 3 + half * 4
  const mid = r.slice(c, c + 5).reduce((a, b) => a + b) / 5
  if (Math.abs(mid - m) > m * 0.6 || !side(c + 5, false)) return null
  if (r[c + 8 + half * 4] < m * 3) return null
  if (half === 6) { const f = PAR.indexOf(par); if (f < 0) return null; out = f + out }
  else if (par !== '0000') return null
  return validCode(out) ? out : null
}
function scanRuns(r) {
  for (let i = 1; i + 27 < r.length; i += 2) {
    const c = (i + 59 < r.length && tryAt(r, i, 6)) || tryAt(r, i, 4)
    if (c) return c
  }
  return null
}
function readLine(v) {
  const n = v.length
  let lo = 255, hi = 0
  for (let i = 0; i < n; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i] }
  if (hi - lo < 30) return null
  for (const k of [0.12, 0.22]) {
    const gap = (hi - lo) * k, ext = [[0, v[0]]]
    let dir = -1, e = 0
    for (let i = 1; i < n; i++) {
      if ((v[i] - v[e]) * dir >= 0) e = i
      else if (Math.abs(v[i] - v[e]) > gap) { ext.push([e, v[e]]); dir = -dir; e = i }
    }
    ext.push([e, v[e]])
    if (ext.length < 28) continue
    const r = []; let last = 0
    for (let j = 1; j < ext.length; j++) {
      const [a, va] = ext[j-1], [b, vb] = ext[j], mid = (va + vb) / 2
      let i = a + 1
      while (i < b && (va > vb ? v[i] > mid : v[i] < mid)) i++
      const x = i - 1 + Math.min(1, Math.max(0, (mid - v[i-1]) / ((v[i] - v[i-1]) || 1)))
      r.push(x - last); last = x
    }
    r.push(n - last)
    const c = scanRuns(r) || scanRuns(r.length % 2 ? r.slice().reverse() : [0, ...r.slice().reverse()])
    if (c) return c
  }
  return null
}
function grayAt(img, x, y) {
  const { data, width: w, height: h } = img
  x = Math.min(w - 1, Math.max(0, x | 0)); y = Math.min(h - 1, Math.max(0, y | 0))
  const k = (y * w + x) * 4
  return (data[k] + data[k+1] * 2 + data[k+2]) / 4
}
function sampleLine(img, x0, y0, x1, y1) {
  const len = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0)))
  const v = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const t = i / (len - 1)
    v[i] = grayAt(img, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t))
  }
  return v
}
function readImage(img, lines = 28) {
  const { width: w, height: h } = img, hits = {}
  const consider = c => c && (hits[c] = (hits[c] || 0) + 1) >= 2 ? c : null
  for (let s = 0; s < lines * 2; s++) {
    const vert = s >= lines, q = s % lines, off = (q % 2 ? 1 : -1) * Math.ceil(q / 2) / lines
    const len = vert ? h : w, pos = Math.floor((vert ? w : h) * (0.5 + off * 0.9))
    const v = vert ? sampleLine(img, pos, 0, pos, h - 1) : sampleLine(img, 0, pos, w - 1, pos)
    const hit = consider(readLine(v))
    if (hit) return hit
  }
  const angles = [-28, -18, -10, 10, 18, 28]
  for (const deg of angles) {
    const rad = deg * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad)
    for (let q = 0; q < 10; q++) {
      const off = ((q % 2 ? 1 : -1) * Math.ceil(q / 2) / 10) * 0.7
      const cx = w * 0.5, cy = h * (0.5 + off)
      const span = Math.hypot(w, h)
      const hit = consider(readLine(sampleLine(img, cx - dx * span, cy - dy * span, cx + dx * span, cy + dy * span)))
      if (hit) return hit
    }
  }
  return null
}

const cv = document.createElement('canvas')
const cx = cv.getContext('2d', { willReadFrequently: true })
let nativeDetector = null, nativeChecked = false
async function getNative() {
  if (nativeChecked) return nativeDetector
  nativeChecked = true
  if (!('BarcodeDetector' in window)) return null
  try {
    const supported = BarcodeDetector.getSupportedFormats ? await BarcodeDetector.getSupportedFormats() : FORMATS
    const formats = FORMATS.filter(f => supported.includes(f))
    if (!formats.length) return null
    nativeDetector = new BarcodeDetector({ formats })
  } catch { nativeDetector = null }
  return nativeDetector
}
function drawSource(src, w, h, max) {
  const s = Math.min(1, max / Math.max(w, h, 1))
  cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s))
  cx.drawImage(src, 0, 0, cv.width, cv.height)
  return cx.getImageData(0, 0, cv.width, cv.height)
}
async function detectNative(src) {
  const det = await getNative()
  if (!det) return ''
  try {
    const codes = await det.detect(src)
    for (const item of codes || []) {
      const code = normalizeCode(item.rawValue)
      if (code) return code
    }
  } catch {}
  return ''
}
async function detect(src, w, h, max) {
  const native = await detectNative(src)
  if (native) return native
  if (!w || !h) return ''
  return readImage(drawSource(src, w, h, max)) || ''
}
function loadImage(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); ok(img) }
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Could not read that photo.')) }
    img.src = url
  })
}
async function decodeFile(file) {
  const img = await loadImage(file)
  return await detect(img, img.width, img.height, 1600) || await detect(img, img.width, img.height, 900) || await detect(img, img.width, img.height, 600)
}

function cameraError(err) {
  const name = err && err.name
  if (!window.isSecureContext) return 'Camera needs a secure HTTPS connection. Use a photo or type the numbers below.'
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'This browser cannot open the camera. Use a photo or type the numbers below.'
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'Camera permission was denied. Allow camera access for this site, or use a photo / type the numbers below.'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No camera was found. Use a photo or type the numbers below.'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'The camera is busy or unavailable. Close other camera apps, or use a photo / type the numbers below.'
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') return 'Could not start the rear camera. Use a photo or type the numbers below.'
  if (name === 'SecurityError') return 'Camera access is blocked in this browser. Use a photo or type the numbers below.'
  return 'Camera isn’t available. Use a photo or type the numbers below.'
}
async function startCamera() {
  if (!window.isSecureContext) throw Object.assign(new Error('insecure'), { name: 'SecurityError' })
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('unsupported'), { name: 'NotFoundError' })
  const tries = [
    { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } },
    { audio: false, video: { facingMode: 'environment' } },
    { audio: false, video: true }
  ]
  let last
  for (const constraints of tries) {
    try { return await navigator.mediaDevices.getUserMedia(constraints) }
    catch (e) { last = e }
  }
  throw last
}

let stream = null, scanId = 0
function stopCam() { scanId++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null }
function closeScan() { stopCam(); document.getElementById('scan')?.remove() }
function statusEl() { return document.getElementById('scan-status') }
function setStatus(text) { const el = statusEl(); if (el) el.textContent = text }
function fillForm(code, data) {
  const f = document.querySelector('#panel form')
  if (!f) return
  if (data && data.name) {
    f.product.value = data.name
    if (data.category) f.category.value = data.category
  }
  f.dataset.barcode = code
}
async function lookupCode(code) {
  const r = await fetch('/api/lookup?code=' + encodeURIComponent(code))
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Lookup failed')
  return d
}
async function applyCode(code) {
  setStatus('Looking up ' + code + '…')
  try {
    const d = await lookupCode(code)
    fillForm(code, d)
    if (d.name) setStatus('Found: ' + d.name)
    else setStatus('Read barcode ' + code + '. Type the product name below.')
  } catch {
    fillForm(code, null)
    setStatus('Read barcode ' + code + ', but lookup failed. Type the name manually.')
  }
}

async function openScan(done) {
  closeScan()
  const my = scanId, o = document.createElement('div')
  o.id = 'scan'
  o.innerHTML = `<video playsinline webkit-playsinline muted autoplay></video><div class="aim"></div><p class="tip">Point your camera at a barcode</p>
  <button type="button" class="x" aria-label="Close scanner">✕</button><div class="alt"><label>📷 Use a photo of the barcode<input type="file" accept="image/*" hidden></label>
  <form><input inputmode="numeric" autocomplete="off" placeholder="Or type the numbers" maxlength="14" aria-label="Barcode numbers"><button type="submit">Go</button></form></div>`
  document.body.append(o)
  const v = o.querySelector('video'), tip = o.querySelector('.tip')
  v.setAttribute('playsinline', '')
  v.setAttribute('webkit-playsinline', '')
  v.muted = true
  v.playsInline = true
  v.autoplay = true
  const finish = c => { closeScan(); try { navigator.vibrate?.(60) } catch {} done(c) }
  o.querySelector('.x').onclick = closeScan
  o.querySelector('form').onsubmit = e => {
    e.preventDefault()
    const c = normalizeCode(e.target[0].value)
    if (c) finish(c)
    else tip.textContent = 'That number doesn’t look right. Check the digits under the barcode.'
  }
  o.querySelector('[type=file]').onchange = async e => {
    const f = e.target.files[0]; if (!f) return
    tip.textContent = 'Reading barcode from photo…'
    try {
      const c = await decodeFile(f)
      if (my !== scanId) return
      if (c) finish(c)
      else tip.textContent = 'No barcode found in that photo. Try a closer, sharper shot, or type the numbers.'
    } catch (err) { tip.textContent = err.message || 'Could not read that photo.' }
  }
  const cameraPromise = startCamera()
  try {
    const st = await cameraPromise
    if (my !== scanId) { st.getTracks().forEach(t => t.stop()); return }
    stream = st
    v.srcObject = st
    await v.play()
    const tick = async () => {
      if (my !== scanId) return
      if (v.videoWidth) {
        const c = await detect(v, v.videoWidth, v.videoHeight, 1280)
        if (c && my === scanId) return finish(c)
      }
      setTimeout(tick, 140)
    }
    tick()
  } catch (err) {
    if (my === scanId) tip.textContent = cameraError(err)
  }
}

function wireForm() {
  const btn = document.querySelector('#barcode-scan')
  if (!btn || btn.dataset.wired) return
  btn.dataset.wired = '1'
  btn.onclick = () => openScan(applyCode)
}
function wireClose() {
  const sheet = document.getElementById('sheet')
  if (!sheet || sheet.dataset.scanWatch) return
  sheet.dataset.scanWatch = '1'
  new MutationObserver(() => { if (!sheet.classList.contains('on')) closeScan() }).observe(sheet, { attributes: true, attributeFilter: ['class'] })
}

document.head.insertAdjacentHTML('beforeend', `<style>
#scan{position:fixed;inset:0;background:#000;z-index:20;display:flex;align-items:center;justify-content:center}
#scan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.aim{width:80%;max-width:360px;height:150px;border:3px solid #e8b955;border-radius:14px;box-shadow:0 0 0 100vmax #0008;background:linear-gradient(#ff4d4d,#ff4d4d) center/90% 2px no-repeat;z-index:1}
.tip{position:absolute;top:calc(70px + env(safe-area-inset-top));left:20px;right:20px;text-align:center;z-index:2;font-weight:600}
#scan .x{position:absolute;top:calc(16px + env(safe-area-inset-top));right:16px;z-index:2}
.alt{position:absolute;bottom:calc(24px + env(safe-area-inset-bottom));left:16px;right:16px;max-width:420px;margin:auto;z-index:2}
.alt label{display:block;text-align:center;background:#fff;color:#000;font-weight:600;padding:13px;border-radius:12px;cursor:pointer}
.alt form{display:flex;gap:8px;margin-top:10px}
.alt input{margin:0;background:#1a1a1a}
.alt button{margin:0;background:#333;color:#fff;padding:0 20px;border-radius:12px}
.pick .scanbtn{flex:1;text-align:center;border:2px dashed #3a3a3a;border-radius:12px;padding:16px 6px;color:#ddd;cursor:pointer;background:none}
</style>`)

window.SnagScan = { validCode, normalizeCode, readImage, decodeFile, detect, openScan, applyCode }
new MutationObserver(() => { wireForm(); wireClose() }).observe(document.body, { childList: true, subtree: true })
wireForm(); wireClose()
})()
