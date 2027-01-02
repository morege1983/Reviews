const fs = require('fs')
const http = require('http')
const path = require('path')
const { barcodeImage, toPng } = require('./barcode-helpers')

const root = path.join(__dirname, '..', 'public')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' }

function writeY4m(file, img, W = 640, H = 480) {
  const y = Buffer.alloc(W * H, 235)
  const u = Buffer.alloc((W / 2) * (H / 2), 128)
  const v = Buffer.alloc((W / 2) * (H / 2), 128)
  const ox = Math.floor((W - img.width) / 2), oy = Math.floor((H - img.height) / 2)
  for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) {
    const x = ox + i, yy = oy + j
    if (x < 0 || yy < 0 || x >= W || yy >= H) continue
    y[yy * W + x] = img.data[(j * img.width + i) * 4] < 128 ? 16 : 235
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, u, v])
  const frames = [Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420\n`)]
  for (let i = 0; i < 15; i++) frames.push(frame)
  fs.writeFileSync(file, Buffer.concat(frames))
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (url.pathname === '/api/app') {
      const a = url.searchParams.get('a')
      res.setHeader('Content-Type', 'application/json')
      if (a === 'me') return res.end(JSON.stringify({ me: { id: 1, name: 'Miguel', email: 'miguel@example.com' } }))
      if (a === 'feed') return res.end(JSON.stringify({ items: [] }))
      return res.end(JSON.stringify({ items: [], me: null }))
    }
    if (url.pathname === '/api/lookup') {
      const code = String(url.searchParams.get('code') || '').replace(/\D/g, '')
      res.setHeader('Content-Type', 'application/json')
      if (code === '3017620422003' || code === '03017620422003') return res.end(JSON.stringify({ name: 'Nutella', category: 'Food', brand: 'Ferrero' }))
      return res.end(JSON.stringify({ name: null }))
    }
    let file = url.pathname === '/' ? '/index.html' : url.pathname
    const full = path.join(root, file)
    if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.statusCode = 404
      return res.end('not found')
    }
    res.setHeader('Content-Type', mime[path.extname(full)] || 'application/octet-stream')
    res.end(fs.readFileSync(full))
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)))
}

async function loadPuppeteer() {
  try { return require('puppeteer-core') }
  catch {
    throw new Error('puppeteer-core is required for the UI test. Run: npm install --no-save puppeteer-core')
  }
}

async function main() {
  const puppeteer = await loadPuppeteer()
  const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/local/bin/google-chrome', '/usr/bin/google-chrome-stable'].find(p => fs.existsSync(p))
  if (!chrome) throw new Error('Chrome is required for the barcode UI test')
  const pngPath = path.join(__dirname, 'nutella-barcode.png')
  const y4mPath = path.join(__dirname, 'nutella-barcode.y4m')
  const barcode = barcodeImage('3017620422003', { scale: 4, height: 120 })
  fs.writeFileSync(pngPath, toPng(barcode))
  writeY4m(y4mPath, barcodeImage('3017620422003', { scale: 4, height: 140 }))
  const server = await startServer()
  const { port } = server.address()
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--use-fake-ui-for-media-stream']
  })
  const page = await browser.newPage()
  page.setDefaultTimeout(15000)
  const results = []
  const check = (name, ok, detail) => {
    results.push({ name, ok, detail })
    console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''))
  }
  try {
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle0' })
    const native = await page.evaluate(() => 'BarcodeDetector' in window)
    check('headless Chrome matches iOS-like path without BarcodeDetector', native === false, 'BarcodeDetector in window: ' + native)
    await page.click('#fab')
    await page.waitForSelector('#barcode-scan')
    await page.click('#barcode-scan')
    await page.waitForSelector('#scan')
    const tip = await page.$eval('#scan .tip', el => el.textContent)
    check('scanner overlay opens', true, tip)
    const photoInput = await page.$('#scan input[type=file]')
    await photoInput.uploadFile(pngPath)
    await page.waitForFunction(() => {
      const status = document.getElementById('scan-status')
      const product = document.querySelector('#panel form input[name=product]')
      return product && product.value === 'Nutella' && status && /Found: Nutella/.test(status.textContent)
    })
    const filled = await page.evaluate(() => ({
      product: document.querySelector('#panel form input[name=product]').value,
      category: document.querySelector('#panel form select[name=category]').value,
      status: document.getElementById('scan-status').textContent,
      scanOpen: !!document.getElementById('scan')
    }))
    check('photo barcode fills product name', filled.product === 'Nutella' && filled.category === 'Food' && !filled.scanOpen, JSON.stringify(filled))

    await page.click('#barcode-scan')
    await page.waitForSelector('#scan form input')
    await page.type('#scan form input', '3017620422003')
    await page.click('#scan form button')
    await page.waitForFunction(() => /Found: Nutella/.test((document.getElementById('scan-status') || {}).textContent || ''))
    check('manual barcode entry works', true)

    await page.click('#barcode-scan')
    await page.waitForSelector('#scan')
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => { const e = new Error('denied'); e.name = 'NotAllowedError'; throw e }
    })
    await page.click('#scan .x')
    await page.click('#barcode-scan')
    await page.waitForFunction(() => /permission was denied/i.test((document.querySelector('#scan .tip') || {}).textContent || ''))
    const denied = await page.$eval('#scan .tip', el => el.textContent)
    check('permission denied shows a clear fallback message', /photo|numbers/i.test(denied), denied)
    await browser.close()

    const live = await puppeteer.launch({
      executablePath: chrome,
      headless: 'new',
      args: [
        '--no-sandbox', '--disable-gpu',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--use-file-for-fake-video-capture=' + y4mPath
      ]
    })
    const livePage = await live.newPage()
    livePage.setDefaultTimeout(15000)
    try {
      await livePage.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle0' })
      await livePage.click('#fab')
      await livePage.waitForSelector('#barcode-scan')
      await livePage.click('#barcode-scan')
      await livePage.waitForFunction(() => {
        const product = document.querySelector('#panel form input[name=product]')
        const status = document.getElementById('scan-status')
        return product && product.value === 'Nutella' && status && /Found: Nutella/.test(status.textContent)
      })
      check('live camera frames decode without BarcodeDetector', true)
    } finally {
      await live.close()
    }
  } finally {
    try { await browser.close() } catch {}
    server.close()
    try { fs.unlinkSync(pngPath) } catch {}
    try { fs.unlinkSync(y4mPath) } catch {}
  }
  if (results.some(r => !r.ok)) process.exit(1)
  console.log('All barcode UI tests passed')
}

main().catch(err => { console.error(err); process.exit(1) })
