'use client'

import { useEffect, useState, useCallback, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { brl, brlShort, numFmt, pctFmt, dateRange, loadConfig } from '@/lib/utils'
import type { Campaign, Config } from '@/lib/types'
import {
  ArrowLeft, RefreshCw, PauseCircle, PlayCircle, Zap,
  TrendingUp, DollarSign, ShoppingBag, BarChart2, Eye, MousePointer,
  AlertTriangle, CheckCircle, Settings, X, ChevronDown
} from 'lucide-react'

// Chart imports
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend } from 'chart.js'
import { Bar, Doughnut } from 'react-chartjs-2'
ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

type Filter = 'all' | 'ENABLE' | 'DISABLE'

function DashboardInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const advId = searchParams.get('adv') || ''

  const [cfg, setCfg] = useState<Config>({ token: '', advId: '', advName: '', costPerSale: 0 })
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [period, setPeriod] = useState(7)
  const [showRules, setShowRules] = useState(false)
  const [roasMin, setRoasMin] = useState('2.0')
  const [cpaMax, setCpaMax] = useState('25')
  const [spendMax, setSpendMax] = useState('300')
  const toastRef = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    const saved = loadConfig()
    if (saved) setCfg({ ...saved, advId: advId || saved.advId })
  }, [advId])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    clearTimeout(toastRef.current)
    toastRef.current = setTimeout(() => setToastMsg(''), 3500)
  }, [])

  const apiHeaders = useCallback(() => ({
    'x-tiktok-token': cfg.token,
    'Content-Type': 'application/json',
  }), [cfg.token])

  const fetchData = useCallback(async () => {
    if (!cfg.token || !cfg.advId) return
    setLoading(true)
    try {
      const { start, end } = dateRange(period)

      const [cRes, rRes] = await Promise.all([
        fetch(`/api/tiktok/campaigns?advertiser_id=${cfg.advId}`, { headers: apiHeaders() }),
        fetch(`/api/tiktok/report?advertiser_id=${cfg.advId}&start_date=${start}&end_date=${end}`, { headers: apiHeaders() }),
      ])

      const [cData, rData] = await Promise.all([cRes.json(), rRes.json()])
      if (cData.code !== 0) throw new Error(cData.message)
      if (rData.code !== 0) throw new Error(rData.message)

      const metrics: Record<string, any> = {}
      for (const row of rData.data?.list || []) {
        metrics[row.dimensions.campaign_id] = row.metrics
      }

      const list: Campaign[] = (cData.data?.list || []).map((c: any) => ({
        id: c.campaign_id,
        name: c.campaign_name,
        status: c.status,
        spend: parseFloat(metrics[c.campaign_id]?.spend || 0),
        revenue: parseFloat(metrics[c.campaign_id]?.total_purchase_value || 0),
        conversions: parseInt(metrics[c.campaign_id]?.purchase || 0),
        impressions: parseInt(metrics[c.campaign_id]?.impressions || 0),
        clicks: parseInt(metrics[c.campaign_id]?.clicks || 0),
        ctr: parseFloat(metrics[c.campaign_id]?.ctr || 0),
      }))

      setCampaigns(list)
      toast(`✓ ${list.length} campanhas carregadas`)
    } catch (e: any) {
      toast('Erro: ' + e.message)
    } finally {
      setLoading(false)
    }
  }, [cfg, period, apiHeaders, toast])

  useEffect(() => {
    if (cfg.token && cfg.advId) fetchData()
  }, [cfg.token, cfg.advId, period]) // eslint-disable-line

  const toggleCampaign = async (c: Campaign) => {
    const action = c.status === 'ENABLE' ? 'pause' : 'resume'
    const label = action === 'pause' ? '⏸ Pausando' : '▶ Ativando'
    toast(`${label} "${c.name}"...`)

    try {
      const res = await fetch('/api/tiktok/pause', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ advertiser_id: cfg.advId, campaign_id: c.id, action }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)

      setCampaigns(prev => prev.map(x => x.id === c.id
        ? { ...x, status: action === 'pause' ? 'DISABLE' : 'ENABLE' }
        : x
      ))
      toast(`${action === 'pause' ? '⏸' : '▶'} "${c.name}" ${action === 'pause' ? 'pausada' : 'ativada'}`)
    } catch (e: any) {
      toast('Erro: ' + e.message)
    }
  }

  const applyRules = async () => {
    const rMin = parseFloat(roasMin) || 2.0
    const cMax = parseFloat(cpaMax) || 25
    const sMax = parseFloat(spendMax) || 300
    const toBePaused = campaigns.filter(c => {
      if (c.status !== 'ENABLE') return false
      const roas = c.spend > 0 ? c.revenue / c.spend : 0
      const cpa = c.conversions > 0 ? c.spend / c.conversions : 9999
      const semConv = c.conversions === 0 && c.spend > sMax
      return roas < rMin || cpa > cMax || semConv
    })

    if (!toBePaused.length) { toast('✓ Nenhuma campanha violou as regras'); return }

    toast(`⏸ Pausando ${toBePaused.length} campanha(s)...`)
    for (const c of toBePaused) await toggleCampaign(c)
    setShowRules(false)
  }

  const calcProfit = (c: Campaign) => c.revenue - c.spend - (cfg.costPerSale * c.conversions)

  const filtered = filter === 'all' ? campaigns : campaigns.filter(c => c.status === filter)
  const sorted = [...filtered].sort((a, b) => calcProfit(b) - calcProfit(a))

  // Aggregate metrics
  const active = campaigns.filter(c => c.status === 'ENABLE')
  const totSpend = campaigns.reduce((a, c) => a + c.spend, 0)
  const totRev = campaigns.reduce((a, c) => a + c.revenue, 0)
  const totConv = campaigns.reduce((a, c) => a + c.conversions, 0)
  const totImp = campaigns.reduce((a, c) => a + c.impressions, 0)
  const totClicks = campaigns.reduce((a, c) => a + c.clicks, 0)
  const totProfit = campaigns.reduce((a, c) => a + calcProfit(c), 0)
  const roas = totSpend > 0 ? totRev / totSpend : 0
  const cpa = totConv > 0 ? totSpend / totConv : 0
  const ctr = totImp > 0 ? (totClicks / totImp) * 100 : 0

  // Chart data
  const top6 = [...campaigns].sort((a, b) => b.revenue - a.revenue).slice(0, 6)
  const chartColors = ['#E24B4A', '#60a5fa', '#4ade80', '#f59e0b', '#a78bfa', '#34d399']

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg)' }}>
      {/* Sidebar */}
      <div style={{ width: 200, flexShrink: 0, background: 'var(--bg2)', borderRight: '0.5px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '1rem', borderBottom: '0.5px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
            <Zap size={15} color="var(--red)" />
            <span style={{ fontSize: 14, fontWeight: 600 }}>AdFlow</span>
          </div>
          <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>{cfg.advName || cfg.advId}</div>
        </div>

        <nav style={{ padding: '0.5rem 0', flex: 1 }}>
          {[
            { icon: <BarChart2 size={14} />, label: 'Dashboard', active: true },
            { icon: <TrendingUp size={14} />, label: 'Campanhas' },
            { icon: <DollarSign size={14} />, label: 'Financeiro' },
          ].map(item => (
            <div key={item.label} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '8px 1rem',
              fontSize: 13, color: item.active ? 'var(--text)' : 'var(--text2)',
              background: item.active ? 'var(--bg3)' : 'transparent',
              borderRight: item.active ? '2px solid var(--red)' : 'none',
              cursor: 'pointer',
            }}>
              {item.icon} {item.label}
            </div>
          ))}
        </nav>

        <div style={{ padding: '0.75rem 1rem', borderTop: '0.5px solid var(--border)' }}>
          <button
            onClick={() => router.push('/')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text2)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'DM Sans, sans-serif' }}
          >
            <ArrowLeft size={13} /> Trocar conta
          </button>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Topbar */}
        <div style={{ background: 'var(--bg2)', borderBottom: '0.5px solid var(--border)', padding: '0.75rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 500 }}>Dashboard</div>
            <div style={{ display: 'flex', background: 'var(--bg3)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius)', padding: 2, gap: 2 }}>
              {[7, 14, 30].map(d => (
                <button key={d} onClick={() => setPeriod(d)} style={{
                  padding: '3px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                  background: period === d ? 'var(--bg2)' : 'transparent',
                  color: period === d ? 'var(--text)' : 'var(--text2)',
                  fontSize: 11, fontFamily: 'DM Sans, sans-serif',
                  boxShadow: period === d ? '0 0 0 0.5px var(--border2)' : 'none',
                }}>{d}d</button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => setShowRules(true)}
              style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 'var(--radius)', border: '0.5px solid rgba(226,75,74,0.4)', background: 'var(--red-dim)', color: '#fca5a5', fontSize: 12, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif' }}
            >
              <PauseCircle size={13} /> Regras de pausa
            </button>
            <button
              onClick={fetchData}
              disabled={loading}
              style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 14px', borderRadius: 'var(--radius)', border: 'none', background: 'var(--red)', color: 'white', fontSize: 12, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, fontFamily: 'DM Sans, sans-serif', fontWeight: 500 }}
            >
              <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
              {loading ? 'Sincronizando...' : 'Sincronizar'}
            </button>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>

          {/* Metrics row 1 */}
          <div className="fade-up" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>
            {[
              { label: 'GASTO', val: brl(totSpend), sub: `${active.length} campanhas ativas`, icon: <DollarSign size={11} /> },
              { label: 'RECEITA', val: brl(totRev), sub: `${numFmt(totConv)} conversões`, icon: <TrendingUp size={11} /> },
              { label: 'LUCRO ESTIMADO', val: brl(totProfit), sub: cfg.costPerSale > 0 ? `custo R$${cfg.costPerSale}/venda` : 'sem custo cadastrado', highlight: true, positive: totProfit >= 0, icon: <BarChart2 size={11} /> },
              { label: 'ROAS', val: roas.toFixed(2) + 'x', sub: roas >= 2.5 ? '✓ acima da meta' : '⚠ abaixo da meta', icon: <TrendingUp size={11} /> },
            ].map((m, i) => (
              <div key={i} style={{
                background: 'var(--bg2)', border: `0.5px solid ${m.highlight ? (m.positive ? 'rgba(74,222,128,0.25)' : 'rgba(226,75,74,0.25)') : 'var(--border)'}`,
                borderRadius: 'var(--radius-lg)', padding: '0.875rem 1rem',
                borderLeft: m.highlight ? `2px solid ${m.positive ? 'var(--green)' : 'var(--red)'}` : undefined,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text2)', letterSpacing: '0.05em', marginBottom: 5 }}>{m.icon} {m.label}</div>
                <div style={{ fontSize: 20, fontWeight: 500, color: m.highlight ? (m.positive ? 'var(--green)' : 'var(--red)') : 'var(--text)', lineHeight: 1 }}>{m.val}</div>
                <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 4 }}>{m.sub}</div>
              </div>
            ))}
          </div>

          {/* Metrics row 2 */}
          <div className="fade-up-1" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>
            {[
              { label: 'CPA', val: cpa > 0 ? brl(cpa) : '—', sub: 'custo por conversão', icon: <ShoppingBag size={11} /> },
              { label: 'CTR', val: pctFmt(ctr), sub: `${numFmt(totClicks)} cliques`, icon: <MousePointer size={11} /> },
              { label: 'IMPRESSÕES', val: totImp >= 1e6 ? (totImp / 1e6).toFixed(1) + 'M' : numFmt(totImp), sub: 'no período', icon: <Eye size={11} /> },
              { label: 'CAMPANHAS', val: String(campaigns.length), sub: `${active.length} ativas · ${campaigns.length - active.length} pausadas`, icon: <BarChart2 size={11} /> },
            ].map((m, i) => (
              <div key={i} style={{ background: 'var(--bg2)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '0.875rem 1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text2)', letterSpacing: '0.05em', marginBottom: 5 }}>{m.icon} {m.label}</div>
                <div style={{ fontSize: 20, fontWeight: 500, color: 'var(--text)', lineHeight: 1 }}>{m.val}</div>
                <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 4 }}>{m.sub}</div>
              </div>
            ))}
          </div>

          {/* Charts */}
          {campaigns.length > 0 && (
            <div className="fade-up-2" style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 8 }}>
              <div style={{ background: 'var(--bg2)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.875rem' }}>
                  <div style={{ fontSize: 12, fontWeight: 500 }}>Top campanhas — Receita vs Gasto vs Lucro</div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    {[['#60a5fa', 'Receita'], ['#E24B4A', 'Gasto'], ['#4ade80', 'Lucro']].map(([c, l]) => (
                      <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text2)' }}>
                        <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} /> {l}
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ height: 190 }}>
                  <Bar
                    data={{
                      labels: top6.map(c => c.name.length > 16 ? c.name.slice(0, 14) + '…' : c.name),
                      datasets: [
                        { label: 'Receita', data: top6.map(c => Math.round(c.revenue)), backgroundColor: '#60a5fa', borderRadius: 3, borderSkipped: false },
                        { label: 'Gasto', data: top6.map(c => Math.round(c.spend)), backgroundColor: '#E24B4A', borderRadius: 3, borderSkipped: false },
                        { label: 'Lucro', data: top6.map(c => Math.round(calcProfit(c))), backgroundColor: '#4ade80', borderRadius: 3, borderSkipped: false },
                      ],
                    }}
                    options={{
                      responsive: true, maintainAspectRatio: false,
                      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ctx.dataset.label + ': ' + brl(ctx.raw as number) } } },
                      scales: {
                        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#666', font: { size: 10 }, maxRotation: 30 } },
                        y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#666', font: { size: 10 }, callback: (v) => brlShort(v as number) } },
                      },
                    }}
                  />
                </div>
              </div>

              <div style={{ background: 'var(--bg2)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '1rem' }}>
                <div style={{ fontSize: 12, fontWeight: 500, marginBottom: '0.875rem' }}>Receita por campanha</div>
                <div style={{ height: 160 }}>
                  <Doughnut
                    data={{
                      labels: top6.map(c => c.name.length > 16 ? c.name.slice(0, 14) + '…' : c.name),
                      datasets: [{ data: top6.map(c => Math.round(c.revenue)), backgroundColor: chartColors, borderWidth: 0, hoverOffset: 4 }],
                    }}
                    options={{ responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false } } }}
                  />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {top6.map((c, i) => (
                    <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text2)' }}>
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: chartColors[i] }} />
                      {c.name.length > 12 ? c.name.slice(0, 10) + '…' : c.name}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="fade-up-3" style={{ background: 'var(--bg2)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', borderBottom: '0.5px solid var(--border)', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Campanhas</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['all', 'ENABLE', 'DISABLE'] as Filter[]).map(f => (
                    <button key={f} onClick={() => setFilter(f)} style={{
                      padding: '3px 10px', borderRadius: 99, fontSize: 10,
                      border: '0.5px solid var(--border)',
                      background: filter === f ? 'var(--bg3)' : 'transparent',
                      color: filter === f ? 'var(--text)' : 'var(--text2)',
                      cursor: 'pointer', fontFamily: 'DM Sans, sans-serif',
                    }}>
                      {f === 'all' ? 'Todas' : f === 'ENABLE' ? 'Ativas' : 'Pausadas'}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: 10, color: 'var(--text3)' }}>{sorted.length} campanhas</span>
              </div>
            </div>

            {sorted.length === 0 ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text2)', fontSize: 13 }}>
                {loading ? 'Carregando campanhas...' : 'Nenhuma campanha encontrada.'}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr>
                      {['CAMPANHA', 'STATUS', 'GASTO', 'RECEITA', 'LUCRO', 'ROAS', 'CPA', 'CONV.', 'CTR', 'AÇÃO'].map(h => (
                        <th key={h} style={{ textAlign: 'left', padding: '7px 10px', color: 'var(--text3)', fontWeight: 400, fontSize: 10, letterSpacing: '0.04em', borderBottom: '0.5px solid var(--border)', whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map(c => {
                      const r = c.spend > 0 ? c.revenue / c.spend : 0
                      const cp = c.conversions > 0 ? c.spend / c.conversions : 0
                      const profit = calcProfit(c)
                      const margin = c.revenue > 0 ? (profit / c.revenue) * 100 : 0
                      const profitColor = profit >= 0 ? 'var(--green)' : 'var(--red)'
                      const roasColor = r >= 2.5 ? 'var(--green)' : r >= 1.5 ? 'var(--amber)' : 'var(--red)'

                      return (
                        <tr key={c.id} style={{ borderBottom: '0.5px solid var(--border)' }}
                          onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--bg3)'}
                          onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                        >
                          <td style={{ padding: '9px 10px', maxWidth: 200 }}>
                            <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                            <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>{c.id}</div>
                          </td>
                          <td style={{ padding: '9px 10px' }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 7px',
                              borderRadius: 99, fontSize: 10, fontWeight: 500,
                              background: c.status === 'ENABLE' ? 'rgba(74,222,128,0.1)' : 'rgba(226,75,74,0.1)',
                              color: c.status === 'ENABLE' ? 'var(--green)' : 'var(--red)',
                            }}>
                              <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.status === 'ENABLE' ? 'var(--green)' : 'var(--red)' }} />
                              {c.status === 'ENABLE' ? 'ativa' : 'pausada'}
                            </span>
                          </td>
                          <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>{brl(c.spend)}</td>
                          <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>{brl(c.revenue)}</td>
                          <td style={{ padding: '9px 10px', minWidth: 100 }}>
                            <div style={{ color: profitColor, fontWeight: 500, whiteSpace: 'nowrap' }}>{brl(profit)}</div>
                            <div style={{ height: 4, borderRadius: 2, background: 'var(--bg)', marginTop: 3, minWidth: 60 }}>
                              <div style={{ height: '100%', borderRadius: 2, background: profitColor, width: `${Math.min(Math.abs(margin), 100)}%` }} />
                            </div>
                            <div style={{ fontSize: 9, color: profitColor, marginTop: 1 }}>{margin.toFixed(0)}%</div>
                          </td>
                          <td style={{ padding: '9px 10px', color: roasColor, fontWeight: 500, whiteSpace: 'nowrap' }}>{r.toFixed(2)}x</td>
                          <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>{cp > 0 ? brl(cp) : '—'}</td>
                          <td style={{ padding: '9px 10px' }}>{numFmt(c.conversions)}</td>
                          <td style={{ padding: '9px 10px' }}>{pctFmt(c.ctr)}</td>
                          <td style={{ padding: '9px 10px' }}>
                            <button
                              onClick={() => toggleCampaign(c)}
                              style={{
                                display: 'flex', alignItems: 'center', gap: 4,
                                padding: '4px 10px', borderRadius: 'var(--radius)', fontSize: 11, cursor: 'pointer',
                                border: `0.5px solid ${c.status === 'ENABLE' ? 'rgba(226,75,74,0.4)' : 'rgba(74,222,128,0.4)'}`,
                                background: c.status === 'ENABLE' ? 'var(--red-dim)' : 'var(--green-dim)',
                                color: c.status === 'ENABLE' ? '#fca5a5' : 'var(--green)',
                                fontFamily: 'DM Sans, sans-serif',
                              }}
                            >
                              {c.status === 'ENABLE' ? <><PauseCircle size={11} /> Pausar</> : <><PlayCircle size={11} /> Ativar</>}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {showRules && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: 'var(--bg2)', border: '0.5px solid var(--border2)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', width: 400, maxWidth: '90%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 2 }}>Regras de pausa automática</div>
                <div style={{ fontSize: 11, color: 'var(--text2)' }}>O sistema calcula localmente e pausa via API individualmente</div>
              </div>
              <button onClick={() => setShowRules(false)} style={{ background: 'none', border: 'none', color: 'var(--text2)', cursor: 'pointer' }}><X size={15} /></button>
            </div>

            {[
              { label: 'Pausar se ROAS abaixo de', val: roasMin, set: setRoasMin, suffix: '', hint: 'Ex: 2.0 = menos de 2x de retorno' },
              { label: 'Pausar se CPA acima de R$', val: cpaMax, set: setCpaMax, suffix: '', hint: 'Ex: 25 = custo por conversão acima de R$25' },
              { label: 'Pausar se gastou mais de R$', val: spendMax, set: setSpendMax, suffix: ' sem nenhuma conversão', hint: 'Ex: 300 = gastou R$300 e zero vendas' },
            ].map(f => (
              <div key={f.label} style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text2)', marginBottom: 5 }}>{f.label}{f.suffix}</label>
                <input
                  type="number"
                  value={f.val}
                  onChange={e => f.set(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'var(--bg3)', color: 'var(--text)', fontSize: 13, fontFamily: 'DM Sans, sans-serif' }}
                />
                <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 3 }}>{f.hint}</div>
              </div>
            ))}

            <div style={{ background: 'var(--red-dim)', border: '0.5px solid rgba(226,75,74,0.2)', borderRadius: 'var(--radius)', padding: '8px 10px', marginBottom: '1.25rem', fontSize: 11, color: '#fca5a5', display: 'flex', gap: 6 }}>
              <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              Cada campanha que violar qualquer regra será pausada individualmente via API. Sem regras do TikTok — controle 100% seu.
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setShowRules(false)} style={{ padding: '7px 14px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'transparent', color: 'var(--text2)', fontSize: 13, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif' }}>Cancelar</button>
              <button onClick={applyRules} style={{ padding: '7px 16px', borderRadius: 'var(--radius)', border: 'none', background: 'var(--red)', color: 'white', fontSize: 13, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif', fontWeight: 500 }}>
                Aplicar agora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div style={{ position: 'fixed', bottom: 20, right: 20, background: '#1a1a1a', color: 'white', padding: '10px 14px', borderRadius: 'var(--radius)', fontSize: 12, zIndex: 999, border: '0.5px solid var(--border2)', maxWidth: 300 }}>
          {toastMsg}
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

export default function Dashboard() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', color: 'var(--text2)' }}>Carregando...</div>}>
      <DashboardInner />
    </Suspense>
  )
}
