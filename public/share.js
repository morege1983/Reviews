const SITE = 'https://snapreviews-one.vercel.app'
const gold = '#e8b955'
function stars(n) { n = Math.round(n); return '★'.repeat(n) + '☆'.repeat(5 - n) }
function clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s }
function font(w, s) { const g = document.createElement('canvas').getContext('2d'); g.font = w + ' ' + s + 'px -apple-system, BlinkMacSystemFont, sans-serif'; return g }
async function card({ id, name, rating, sub }) {
  const img = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '/api/app?a=photo&id=' + id })
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = 1080; c.height = 1350
  g.fillStyle = '#0f0f0f'; g.fillRect(0, 0, 1080, 1350)
  if (img) { const s = Math.max(1080 / img.width, 900 / img.height), w = img.width * s, h = img.height * s; g.drawImage(img, (1080 - w) / 2, (900 - h) / 2, w, h) }
  g.fillStyle = 'rgba(15,15,15,.85)'; g.fillRect(0, 900, 1080, 450)
  g.fillStyle = gold; g.font = '700 64px -apple-system, BlinkMacSystemFont, sans-serif'; g.fillText(stars(rating), 60, 1020)
  g.fillStyle = '#fff'; g.font = '700 52px -apple-system, BlinkMacSystemFont, sans-serif'; g.fillText(clip(name, 28), 60, 1110)
  if (sub) { g.fillStyle = '#ccc'; g.font = '400 36px -apple-system, BlinkMacSystemFont, sans-serif'; g.fillText(clip(sub, 50), 60, 1170) }
  g.fillStyle = '#fff'; g.font = '700 40px -apple-system, BlinkMacSystemFont, sans-serif'; g.fillText('SnagReview', 155, 1262)
  const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85))
  return new File([b], 'snagreview.jpg', { type: 'image/jpeg' })
}
async function open(opts) {
  const files = opts.file ? [opts.file] : []
  if (navigator.share && navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ title: opts.title, text: opts.text, url: opts.url, files }); return } catch (e) { if (e.name === 'AbortError') return }
  }
  if (navigator.share) { try { await navigator.share({ title: opts.title, text: opts.text, url: opts.url }); return } catch (e) { if (e.name === 'AbortError') return } }
  await navigator.clipboard.writeText(opts.url)
  alert('Link copied')
}
const shareApp = () => open({ title: 'SnagReview', text: 'Check out SnagReview. Snap a photo of a product and share your review!', url: SITE + '/' })
const shareReview = r => open({ title: r.product, url: SITE + '/r/' + r.id, file: null,
  text: `${r.product}: ${stars(r.rating)} ${r.body ? '“' + clip(r.body.replace(/\s+/g, ' '), 100) + '” ' : ''}on SnagReview` })
const shareProduct = (p, items) => {
  const n = items.length, avg = items.reduce((s, r) => s + r.rating, 0) / n, sub = `${avg.toFixed(1)} · ${n} review${n > 1 ? 's' : ''}`
  open({ id: p.id, name: p.product, rating: avg, sub, title: p.product, url: `${SITE}/p/${p.id}`, text: `${p.product}: ${avg.toFixed(1)} out of 5 ${stars(avg)} (${n} review${n > 1 ? 's' : ''}) on SnagReview` })
}
function btn(label, fn) { const b = document.createElement('button'); b.className = 'link'; b.textContent = label; b.onclick = fn; return b }
function wire() {
  const main = document.querySelector('#main'), h = location.hash.slice(1)
  if (!h) { if (!main.querySelector('.link') && !main.textContent.startsWith('Loading')) main.append(btn('Share SnagReview', shareApp)); return }
  if (h === 'me') main.querySelector('h3')?.before(btn('Invite friends to SnagReview', shareApp))
}
addEventListener('hashchange', () => setTimeout(wire, 50))
setTimeout(wire, 100)
