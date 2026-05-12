export const brl = (v: number) =>
  'R$\u00a0' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const brlShort = (v: number) => {
  if (v >= 1_000_000) return 'R$\u00a0' + (v / 1_000_000).toFixed(1) + 'M'
  if (v >= 1_000) return 'R$\u00a0' + (v / 1_000).toFixed(1) + 'k'
  return 'R$\u00a0' + v.toFixed(0)
}

export const numFmt = (v: number) => Number(v).toLocaleString('pt-BR')

export const pctFmt = (v: number) => Number(v).toFixed(2) + '%'

export const dateRange = (days: number) => {
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - days)
  const fmt = (d: Date) => d.toISOString().split('T')[0]
  return { start: fmt(start), end: fmt(end) }
}

export const STORAGE_KEY = 'adflow_config'

export const loadConfig = () => {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

export const saveConfig = (cfg: object) => {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg))
}
