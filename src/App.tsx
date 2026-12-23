import { useState, useEffect, useCallback, useRef } from 'react'

interface Coin {
  id: string
  symbol: string
  name: string
  image: string
  current_price: number
  price_change_percentage_24h: number | null
  market_cap: number | null
}

const PER_PAGE = 250
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const fetchPage = async (page: number, retries = 6): Promise<Coin[] | null> => {
  const url =
    `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${PER_PAGE}&page=${page}&sparkline=false&price_change_percentage=24h`
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      if (res.status === 429) {
        await sleep(2500 * (i + 1))
        continue
      }
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return (await res.json()) as Coin[]
    } catch (err) {
      await sleep(1200 * (i + 1))
    }
  }
  return null
}

const colorFor = (change: number | null): React.CSSProperties => {
  if (change == null || Math.abs(change) < 0.05) return { backgroundColor: '#64748b' }
  const a = Math.min(Math.abs(change) / 12, 1)
  const opacity = Math.round(40 + a * 60) / 100
  if (change > 0) return { backgroundColor: `rgba(34, 197, 94, ${opacity})` }
  return { backgroundColor: `rgba(239, 68, 68, ${opacity})` }
}

export default function App() {
  const [page, setPage] = useState(1)
  const [coins, setCoins] = useState<Coin[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [grid, setGrid] = useState({ rows: 1, cols: 1, tileW: 0, tileH: 0 })
  const mainRef = useRef<HTMLDivElement>(null)

  const MIN_TILE = 12

  useEffect(() => {
    const GAP = 1

    const updateGrid = () => {
      const el = mainRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      const tileCount = PER_PAGE
      const hardCapCols = Math.max(1, Math.floor(w / MIN_TILE))
      let best: { rows: number; cols: number } | null = null
      let bestScore = Infinity
      for (let r = 1; r <= tileCount; r++) {
        const c = Math.min(Math.ceil(tileCount / r), hardCapCols)
        if (c < 1) continue
        const tileW = (w - GAP * (c - 1)) / c
        const tileH = (h - GAP * (r - 1)) / r
        if (tileW < MIN_TILE || tileH < MIN_TILE) continue
        const score = Math.abs(tileW - tileH) / Math.max(tileW, tileH)
        if (score < bestScore) {
          bestScore = score
          best = { rows: r, cols: c }
        }
      }
      const rows = best?.rows ?? 1
      const cols = best?.cols ?? tileCount
      const tileW = (w - GAP * (cols - 1)) / cols
      const tileH = (h - GAP * (rows - 1)) / rows
      setGrid({ rows, cols, tileW, tileH })
    }
    updateGrid()
    window.addEventListener('resize', updateGrid)
    return () => window.removeEventListener('resize', updateGrid)
  }, [])

  const load = useCallback(async (p: number) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPage(p)
      if (!data || data.length === 0) throw new Error('No data returned from CoinGecko')
      setCoins(data)
      setPage(p)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load coins')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(page)

    const timer = setInterval(() => load(page), 60000)
    return () => clearInterval(timer)
  }, [load, page])

  const prev = () => setPage((p) => Math.max(1, p - 1))
  const next = () => setPage((p) => p + 1)

  return (
    <div className="min-h-screen bg-[#0b0c10] text-slate-100 font-sans flex flex-col overflow-hidden">
      <header className="hdr">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full animate-pulse ${loading ? 'bg-green-400' : 'bg-slate-500'}`}></div>
          <div className="title">CryptoMap</div>
          <span className="sub">· 24h change mosaic · CoinGecko</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="badge">Page {page}</span>
          {loading ? (
            <span className="badge animate-pulse">updating…</span>
          ) : (
            <button className="btn" onClick={() => load(page)} disabled={loading}>
              Refresh
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="p-2 text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded text-center">
          {error}
        </div>
      )}

      <main
        ref={mainRef}
        className="flex-1 grid gap-[1px] p-0 overflow-hidden"
        style={{
          width: '100%',
          gridTemplateRows: `repeat(${grid.rows}, ${grid.tileH}px)`,
          gridTemplateColumns: `repeat(${grid.cols}, ${grid.tileW}px)`,
        }}
      >
        {coins.map((c) => (
          <a
            key={c.id}
            href={`https://www.coingecko.com/en/coins/${c.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="token-link"
          >
            <div
              className="token"
              style={colorFor(c.price_change_percentage_24h)}
              title={`${c.name} (${c.symbol.toUpperCase()}): $${c.current_price?.toLocaleString()} · 24h ${(c.price_change_percentage_24h ?? 0).toFixed(2)}%`}
            >
              <div className="name">{c.symbol.toUpperCase()}</div>
              <div className="chg">{c.price_change_percentage_24h?.toFixed(1) ?? '—'}%</div>
            </div>
          </a>
        ))}
        {loading && coins.length === 0 && (
          <div className="col-span-full text-slate-500 text-sm">Loading tokens from CoinGecko…</div>
        )}
      </main>

      <footer className="foot flex-shrink-0 justify-center">
        <button className="btn" onClick={prev} disabled={loading || page === 1}>
          Prev
        </button>
        <span className="badge">{page}</span>
        <button className="btn" onClick={next} disabled={loading}>
          Next
        </button>
      </footer>
    </div>
  )
}
