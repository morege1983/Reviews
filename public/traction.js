(() => {
  const optOut = !!(navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1')
  const known = ['x', 'producthunt', 'reddit', 'hackernews', 'indiehackers', 'peerlist', 'betalist', 'uneed', 'friends', 'search', 'shared', 'direct', 'other']
  const storage = {
    get(k) { try { return localStorage.getItem(k) } catch { return null } },
    set(k, v) { try { localStorage.setItem(k, v) } catch {} }
  }
  function detect() {
    let utm = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase()
    if (utm === 'twitter') utm = 'x'
    if (utm) return known.includes(utm) ? utm : 'other'
    try {
      if (document.referrer) {
        const r = new URL(document.referrer), h = r.hostname.toLowerCase().replace(/^www\./, '')
        const is = d => h === d || h.endsWith('.' + d)
        if (r.origin !== location.origin) {
          if (is('x.com') || is('t.co') || is('twitter.com')) return 'x'
          if (is('producthunt.com')) return 'producthunt'
          if (is('reddit.com')) return 'reddit'
          if (is('news.ycombinator.com')) return 'hackernews'
          if (is('indiehackers.com')) return 'indiehackers'
          if (is('peerlist.io')) return 'peerlist'
          if (is('google.com') || is('bing.com') || is('duckduckgo.com') || is('search.yahoo.com')) return 'search'
          return 'other'
        }
      }
    } catch {}
    if (/^\/(p|r)\/[^/]+/.test(location.pathname)) return 'shared'
    return 'direct'
  }
  let source = 'unknown'
  if (!optOut) {
    let saved = null
    try { saved = JSON.parse(storage.get('sr_first_source') || 'null') } catch {}
    if (saved && known.includes(saved.source) && Date.now() - saved.at < 30 * 86400000 && Date.now() >= saved.at) {
      source = saved.source
    } else {
      source = detect()
      storage.set('sr_first_source', JSON.stringify({ source, at: Date.now() }))
    }
  }
  let user = null, pending = false
  const today = () => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(p => [p.type, p.value]))
    return `${parts.year}-${parts.month}-${parts.day}`
  }
  async function visit() {
    if (optOut || !user || user.admin || pending || document.visibilityState === 'hidden') return
    const id = user.id, key = `${id}:${today()}`
    if (storage.get('sr_traction_visit') === key) return
    pending = true
    try {
      const r = await fetch('/api/app?a=traction-visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      if (r.ok) storage.set('sr_traction_visit', key)
    } catch {} finally {
      pending = false
      if (user && user.id !== id) visit()
    }
  }
  window.snagTraction = {
    signup: () => optOut ? { optOut: true } : { source },
    setUser(u) { user = u; visit() }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') visit() })
})()
