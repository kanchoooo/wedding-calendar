import { net } from 'electron'

/**
 * 링크 미리보기: 그 링크 주소에 접속해 제목·대표 그림·설명을 읽는다 (CLAUDE.md 10절 「링크 미리보기」)
 * 1MB·8초까지만 읽고, 사용자 정보는 아무것도 보내지 않는다.
 */
export async function linkPreview(raw: string): Promise<{ title: string; image: string | null; desc: string; site: string } | null> {
  let url: URL
  try {
    url = new URL(String(raw).trim())
  } catch {
    return null
  }
  if (!/^https?:$/.test(url.protocol)) return null
  // 네이버 블로그는 본문이 iframe 이라 모바일 주소가 제목·그림을 바로 준다
  if (url.hostname === 'blog.naver.com') url = new URL('https://m.blog.naver.com' + url.pathname + url.search)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await net.fetch(url.toString(), { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) WeddingCalendar', Accept: 'text/html' } })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) return { title: url.hostname, image: null, desc: '', site: url.hostname }
    const reader = res.body!.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (size < 1_000_000) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      size += value.length
      if (new TextDecoder().decode(value).includes('</head>')) break
    }
    void reader.cancel().catch(() => {})
    const html = new TextDecoder('utf-8').decode(Buffer.concat(chunks))
    const meta = (prop: string): string => {
      const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, 'i')
      const tag = re.exec(html)?.[0] ?? ''
      return decode(/content=["']([^"']*)["']/i.exec(tag)?.[1] ?? '')
    }
    const title = meta('og:title') || meta('twitter:title') || decode(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '') || url.hostname
    let image = meta('og:image') || meta('twitter:image') || null
    if (image) {
      try {
        image = new URL(image, url).toString()
        if (!/^https:/.test(image)) image = null
      } catch {
        image = null
      }
    }
    return { title: title.trim().slice(0, 200), image, desc: (meta('og:description') || meta('description')).trim().slice(0, 300), site: meta('og:site_name') || url.hostname.replace(/^www\./, '') }
  } catch {
    return { title: url.hostname, image: null, desc: '', site: url.hostname }
  } finally {
    clearTimeout(timer)
  }
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
}
