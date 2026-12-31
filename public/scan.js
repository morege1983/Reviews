// Minimal EAN-13 / UPC-A / EAN-8 reader.
const L = ['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112'].map(s => [...s].map(Number))
const PAR = ['000000','001011','001101','001110','010011','011001','011100','010101','010110','011010']
function validCode(c) {
  if (!/^(\d{8}|\d{12,14})$/.test(c)) return false
  let s = 0
  for (let i = c.length - 2, w = 3; i >= 0; i--, w = 4 - w) s += c[i] * w
  return (10 - s % 10) % 10 === +c[c.length - 1]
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
  for (let i = 1; i + 43 < r.length; i += 2) {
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
    if (ext.length < 46) continue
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
function readImage(img, lines = 24) {
  const { data, width: w, height: h } = img, hits = {}
  const g = (x, y) => { const k = (y * w + x) * 4; return (data[k] + data[k+1] * 2 + data[k+2]) / 4 }
  for (let s = 0; s < lines * 2; s++) {
    const vert = s >= lines, q = s % lines, off = (q % 2 ? 1 : -1) * Math.ceil(q / 2) / lines
    const len = vert ? h : w, pos = Math.floor((vert ? w : h) * (0.5 + off * 0.9)), v = new Float32Array(len)
    for (let i = 0; i < len; i++) v[i] = vert ? g(pos, i) : g(i, pos)
    const c = readLine(v)
    if (c && (hits[c] = (hits[c] || 0) + 1) >= 2) return c
  }
  return null
}

// Scanner UI
let stream = null, scanId = 0
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true })
const native = 'BarcodeDetector' in window ? new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] }) : null
async function detect(src, w, h, max) {
  if (native) try { const f = (await native.detect(src)).map(x => x.rawValue).find(validCode); if (f) return f } catch {}
  const s = Math.min(1, max / Math.max(w, h))
  cv.width = Math.round(w * s); cv.height = Math.round(h * s)
  cx.drawImage(src, 0, 0, cv.width, cv.height)
  return readImage(cx.getImageData(0, 0, cv.width, cv.height))
}
function stopCam() { scanId++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null }
function closeScan() { stopCam(); document.getElementById('scan')?.remove() }
async function openScan(done) {
  closeScan()
  const my = scanId, o = document.createElement('div')
  o.id = 'scan'
  o.innerHTML = `<video playsinline muted autoplay></video><div class="aim"></div><p class="tip">Point your camera at a barcode</p>
  <button class="x" aria-label="Close">✕</button><div class="alt"><label>📷 Use a photo of the barcode<input type="file" accept="image/*" hidden></label>
  <form><input inputmode="numeric" placeholder="Or type the numbers" maxlength="14"><button>Go</button></form></div>`
  document.body.append(o)
  const v = o.querySelector('video'), tip = o.querySelector('.tip')
  const finish = c => { closeScan(); navigator.vibrate?.(60); done(c) }
  o.querySelector('.x').onclick = closeScan
  o.querySelector('form').onsubmit = e => { e.preventDefault(); const c = e.target[0].value.replace(/\D/g, ''); validCode(c) ? finish(c) : tip.textContent = 'That number doesn’t look right. Check the digits.' }
  o.querySelector('[type=file]').onchange = e => {
    const f = e.target.files[0]; if (!f) return
    const i = new Image(); i.src = URL.createObjectURL(f)
    i.onload = async () => { const c = await detect(i, i.width, i.height, 1600) || await detect(i, i.width, i.height, 900); URL.revokeObjectURL(i.src); c ? finish(c) : tip.textContent = 'No barcode found in that photo. Try a closer, sharper one.' }
    i.onerror = () => tip.textContent = 'Could not read that photo.'
  }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
    if (my !== scanId) return st.getTracks().forEach(t => t.stop())
    stream = st; v.srcObject = st; await v.play()
    const tick = async () => {
      if (my !== scanId) return
      if (v.videoWidth) { const c = await detect(v, v.videoWidth, v.videoHeight, 1280); if (c && my === scanId) return finish(c) }
      setTimeout(tick, 120)
    }
    tick()
  } catch { if (my === scanId) tip.textContent = 'Camera isn’t available. Use a photo or type the numbers below.' }
}
const lookup = async c => { const r = await fetch('/api/lookup?code=' + c); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Lookup failed.'); return d }
const facts = d => [['Brand', d.brand], ['Size', d.size], ['Model', d.model], ['Color', d.color]].filter(x => x[1]).map(x => `<b>${x[0]}:</b> ${esc(x[1])}`).join('<br>')

let scanned = null
const baseApi = api
api = async (a, body, qs) => {
  if (a === 'post' && scanned) body = { ...body, code: scanned.code, info: scanned.info }
  if (a === 'product') { const d = await baseApi(a, body, qs); window.shown = d.items.find(r => r.info) || null; return d }
  return baseApi(a, body, qs)
}
const baseCompose = compose
compose = (name, c, code) => gated(() => {
  scanned = null; baseCompose(name, c)
  const f = $('#panel form'), box = document.createElement('div')
  box.innerHTML = '<button type="button" class="scanbtn">Scan barcode</button><div class="found" hidden></div>'
  f.product.before(box)
  const out = box.querySelector('.found')
  const run = async code => {
    scanned = { code, info: null }; out.hidden = false; out.textContent = 'Looking up ' + code + '…'
    let d = {}
    try { d = await lookup(code) } catch {}
    if (!scanned || scanned.code !== code) return
    if (d.name) {
      f.product.value = d.name; f.category.value = d.category || 'Other'; scanned.info = d
      out.innerHTML = `✓ <b>${esc(d.name)}</b><br>${facts(d)}<small>Source: ${esc(d.source)}. You can edit the name below.</small>`
    } else out.textContent = `Read barcode ${code}, but couldn’t find this product. Type the name below and SnapReview will remember it next time.`
  }
  box.querySelector('button').onclick = () => openScan(run)
  if (code) run(code)
})
$('#fab').onclick = () => compose()

const baseRoute = route
route = async q => {
  window.shown = null; await baseRoute(q)
  const hero = $('.hero')
  if (hero && window.shown && facts(shown.info) && !$('.facts')) hero.nextElementSibling.querySelector('.btn').insertAdjacentHTML('beforebegin', `<div class="facts">${facts(shown.info)}</div>`)
}
onhashchange = () => route()
if (location.hash.startsWith('#p/')) loadMe().catch(() => {}).then(() => route())

const sb = document.createElement('button')
sb.className = 'scanmini'; sb.innerHTML = '<svg width="26" height="22" viewBox="0 0 26 22" stroke="currentColor"><path d="M2 0v22M12 0v22M20 0v22" stroke-width="3"/><path d="M7 0v22M16 0v22M24 0v22" stroke-width="1.5"/></svg>'; sb.setAttribute('aria-label', 'Scan a barcode to search')
const wrap = document.createElement('div'); wrap.className = 'srow'; $('#q').before(wrap); wrap.append($('#q'), sb)
sb.onclick = () => openScan(async code => {
  sheet('Searching', '<p class="msg">Looking up ' + code + '…</p>')
  let d = {}; try { d = await lookup(code) } catch {}
  if (d.k) { shut(); return go('p/' + encodeURIComponent(d.k)) }
  sheet(d.name ? esc(d.name) : 'New product', `<div class="found">${d.name ? facts(d) || 'Found it!' : 'Barcode ' + code}<small>${d.source ? 'Source: ' + esc(d.source) + '. ' : ''}No reviews yet.</small></div><button class="btn" id="first">Be the first to review it</button>`)
  $('#first').onclick = () => { compose('', 'Other', code) }
})
document.head.insertAdjacentHTML('beforeend', `<style>
#scan{position:fixed;inset:0;background:#000;z-index:20;display:flex;align-items:center;justify-content:center}
#scan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.aim{width:80%;max-width:360px;height:150px;border:3px solid #e8b955;border-radius:14px;box-shadow:0 0 0 100vmax #0008;background:linear-gradient(#ff4d4d,#ff4d4d) center/90% 2px no-repeat;z-index:1}
.tip{position:absolute;top:calc(70px + env(safe-area-inset-top));left:20px;right:20px;text-align:center;z-index:2;font-weight:600}
#scan .x{position:absolute;top:calc(16px + env(safe-area-inset-top));right:16px;z-index:2}
.alt{position:absolute;bottom:calc(24px + env(safe-area-inset-bottom));left:16px;right:16px;max-width:420px;margin:auto;z-index:2}
.alt label{display:block;text-align:center;background:#fff;color:#000;font-weight:600;padding:13px;border-radius:12px;cursor:pointer}
.alt form{display:flex;gap:8px}.alt button{margin-top:10px;background:#333;padding:0 20px;border-radius:12px}
.scanbtn{width:100%;margin-top:10px;padding:13px;border-radius:12px;border:1px solid #e8b955;color:#e8b955;font-weight:600}
.found,.facts{background:#1f1c14;border:1px solid #4a3d22;border-radius:12px;padding:12px;margin-top:10px;font-size:15px}
.found small{display:block;margin-top:6px}
.srow{display:flex;gap:8px}.scanmini{margin-top:10px;flex:none;width:52px;border-radius:12px;background:#1a1a1a;border:1px solid #e8b955;color:#e8b955;font-size:24px}
</style>`)
