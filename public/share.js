// Social sharing
(() => {
const SITE = 'https://snapreviews-one.vercel.app'
const ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v8h14v-8"/></svg>'
const clip = (s, n) => s.length > n ? s.slice(0, n - 1).trim() + '…' : s
let revs = {}, cur = null

const prevApi = api
api = async (a, body, qs) => { const d = await prevApi(a, body, qs); if (a === 'product' || a === 'mine') revs = Object.fromEntries(d.items.map(r => [r.id, r])); return d }

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })
function wrapText(g, text, max, lines) {
  const out = []; let line = ''
  for (let w of String(text).split(/\s+/).filter(Boolean)) {
    while (g.measureText(w).width > max) w = w.slice(0, -1)
    const t = line ? line + ' ' + w : w
    if (g.measureText(t).width > max) { out.push(line); line = w } else line = t
  }
  if (line) out.push(line)
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/.{0,2}$/, '…') }
  return out
}
async function card(s) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350
  const g = c.getContext('2d'), font = (w, px) => g.font = `${w} ${px}px -apple-system, Helvetica, Arial, sans-serif`
  g.fillStyle = '#0f0f0f'; g.fillRect(0, 0, 1080, 1350)
  const icon = await load('/api/app?a=icon')
  if (s.id) {
    const im = await load(pic(s.id)), H = s.body ? 700 : 800, k = Math.max(1080 / im.width, H / im.height)
    g.save(); g.beginPath(); g.rect(0, 0, 1080, H); g.clip()
    g.drawImage(im, (1080 - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); g.restore()
    let y = H + 90
    font(700, 60); g.fillStyle = '#fff'; wrapText(g, s.name, 960, 2).forEach(l => { g.fillText(l, 60, y); y += 70 })
    font(400, 64); g.fillStyle = '#e8b955'; g.fillText(stars(s.rating), 60, y + 6)
    const sw = g.measureText(stars(s.rating)).width
    font(400, 38); g.fillStyle = '#aaa'; g.fillText(clip(s.sub, 30), 84 + sw, y); y += 70
    if (s.body) { font(400, 40); g.fillStyle = '#ddd'; wrapText(g, '“' + s.body + '”', 960, y < 1000 ? 3 : 2).forEach(l => { g.fillText(l, 60, y); y += 52 }) }
    g.drawImage(icon, 50, 1220, 90, 90)
    font(700, 40); g.fillStyle = '#fff'; g.fillText('SnapReview', 155, 1262)
    font(400, 28); g.fillStyle = '#999'; g.fillText(SITE.slice(8), 155, 1300)
  } else {
    g.textAlign = 'center'; g.drawImage(icon, 290, 230, 500, 500)
    font(700, 110); g.fillStyle = '#fff'; g.fillText('SnapReview', 540, 880)
    font(400, 48); g.fillStyle = '#ccc'; g.fillText('Snap a photo. Share your review.', 540, 980)
    font(400, 64); g.fillStyle = '#e8b955'; g.fillText(stars(5), 540, 1090)
    font(400, 36); g.fillStyle = '#999'; g.fillText(SITE.slice(8), 540, 1230)
  }
  const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9))
  return new File([b], 'snapreview.jpg', { type: 'image/jpeg' })
}
async function copy(t) {
  try { await navigator.clipboard.writeText(t); return true } catch {}
  const i = document.createElement('textarea'); i.value = t; i.style.position = 'fixed'; i.style.opacity = 0; document.body.append(i); i.select(); i.setSelectionRange(0, t.length)
  let ok = false; try { ok = document.execCommand('copy') } catch {} i.remove(); return ok
}
const say = t => { const m = $('#shmsg'); if (m) m.textContent = t }
const nativeShare = async d => { try { await navigator.share(d); return true } catch (e) { return e.name === 'AbortError' } }

function open(s) {
  cur = s
  const E = encodeURIComponent, u = E(s.url), t = E(s.text), both = E(s.text + ' ' + s.url)
  const nets = [
    ['X', '#000', `https://twitter.com/intent/tweet?text=${t}&url=${u}`],
    ['Facebook', '#1877f2', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ['WhatsApp', '#1f9d55', `https://wa.me/?text=${both}`],
    ['Threads', '#222', `https://www.threads.net/intent/post?text=${both}`],
    ['Reddit', '#e8460f', `https://www.reddit.com/submit?url=${u}&title=${t}`],
    ['Text', '#2fa84f', `sms:?&body=${both}`],
    ['Email', '#555', `mailto:?subject=${E(s.title)}&body=${both}`],
    ['LinkedIn', '#0a66c2', `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
  ]
  sheet('Share', `<p class="muted shp">${esc(s.text)}</p>
  ${navigator.share ? `<button class="btn" id="shnat">${ICON} Share with any app</button>` : ''}
  <div class="nets">${nets.map(([n, c, h]) => `<a href="${h}" ${h.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}><i style="background:${c}">${n[0]}</i>${n}</a>`).join('')}</div>
  <div class="row"><button class="btn" id="shcopy">Copy link</button><button class="btn" id="shimg" disabled>Preparing image…</button></div>
  <p class="muted shp" id="shmsg">Use the image for Instagram, TikTok or Stories.</p>`)
  if ($('#shnat')) $('#shnat').onclick = async () => { if (!await nativeShare({ title: s.title, text: s.text, url: s.url })) say('Sharing isn’t available here. Try Copy link.') }
  $('#shcopy').onclick = async () => say(await copy(s.url) ? 'Link copied!' : s.url)
  card(s).then(f => {
    if (cur !== s || !$('#shimg')) return
    const b = $('#shimg'); b.disabled = false; b.textContent = 'Share as image'
    b.onclick = async () => {
      if (navigator.canShare?.({ files: [f] }) && await nativeShare({ files: [f] })) return
      copy(s.url)
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      say('Image saved and link copied. Post the image on Instagram or TikTok.')
    }
  }).catch(() => { if ($('#shimg')) $('#shimg').hidden = true })
}
const shareApp = () => open({ title: 'SnapReview', text: 'Check out SnapReview. Snap a photo of a product and share your review!', url: SITE + '/' })
const shareRev = r => open({ id: r.id, name: r.product, rating: r.rating, sub: 'by ' + r.name, body: r.body, title: r.product, url: `${SITE}/r/${r.id}`,
  text: `${r.product}: ${stars(r.rating)} ${r.body ? '“' + clip(r.body.replace(/\s+/g, ' '), 100) + '” ' : ''}on SnapReview` })
const shareProd = () => {
  const all = Object.values(revs), p = window.cur, n = all.length, avg = all.reduce((x, r) => x + r.rating, 0) / n, sub = `${avg.toFixed(1)} · ${n} review${n > 1 ? 's' : ''}`
  open({ id: p.id, name: p.product, rating: avg, sub, title: p.product, url: `${SITE}/p/${p.id}`, text: `${p.product}: ${avg.toFixed(1)} out of 5 ${stars(avg)} (${n} review${n > 1 ? 's' : ''}) on SnapReview` })
}
const btn = (label, fn) => { const b = document.createElement('button'); b.className = 'shbtn'; b.innerHTML = ICON + ' ' + label; b.onclick = fn; return b }

function decorate() {
  const h = location.hash.slice(1)
  if (h === 'admin' || main.querySelector('.shbtn')) return
  if (!h) { if (!main.querySelector('.link') && !main.textContent.startsWith('Loading')) main.append(btn('Share SnapReview', shareApp)); return }
  if (h === 'me') main.querySelector('h3')?.before(btn('Invite friends to SnapReview', shareApp))
  else if ($('.hero')) $('.hero').nextElementSibling.append(btn('Share this product', shareProd))
  let focus = null; if ($('.hero')) try { focus = sessionStorage.focus; sessionStorage.removeItem('focus') } catch {}
  main.querySelectorAll('.rev').forEach(el => {
    const r = revs[(el.querySelector('img').getAttribute('src').match(/id=(\d+)/) || [])[1]]
    if (!r) return
    const b = document.createElement('button'); b.className = 'link shlink'; b.textContent = 'Share'; b.onclick = () => shareRev(r)
    el.querySelector('small').nextElementSibling.after(b)
    if (String(r.id) === focus) { el.classList.add('hl'); $('.hero').src = pic(r.id); el.scrollIntoView({ block: 'center' }) }
  })
}
const mo = new MutationObserver(decorate); mo.observe(main, { childList: true })
decorate()

document.head.insertAdjacentHTML('beforeend', `<style>
.shbtn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;padding:12px;border-radius:12px;border:1px solid #e8b955;color:#e8b955;font-weight:600}
#shnat{display:flex;align-items:center;justify-content:center;gap:8px}
.shlink{color:#e8b955}.shp{margin-top:12px;font-size:14px;overflow-wrap:anywhere}
.nets{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 6px;margin:18px 0}
.nets a{color:#ddd;text-decoration:none;text-align:center;font-size:13px}
.nets i{display:flex;align-items:center;justify-content:center;width:50px;height:50px;margin:0 auto 6px;border-radius:50%;font-style:normal;font-weight:700;font-size:20px;color:#fff;border:1px solid #ffffff22}
.hl{outline:2px solid #e8b955;outline-offset:6px;border-radius:8px}
</style>`)
})()
