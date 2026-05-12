'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { brl, brlShort, loadConfig, saveConfig } from '@/lib/utils'
import { TrendingUp, Zap, Settings, RefreshCw, ChevronRight, DollarSign, ShoppingBag, BarChart2, AlertCircle, X } from 'lucide-react'

interface Advertiser {
  advertiser_id: string
  name: string
  status: string
  spend: number
  revenue: number
  conversions: number
  campaign_count: number
}

interface BCCard {
  bc_id: string
  name: string
  advertisers: Advertiser[]
  total_spend: number
  total_revenue: number
  total_conversions: number
}

export default function Home() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [costPerSale, setCostPerSale] = useState('35')
  const [showConfig, setShowConfig] = useState(false)
  const [bcs, setBcs] = useState<BCCard[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState(7)

  useEffect(() => {
    const cfg = loadConfig()
    if (cfg?.token) {
      setToken(cfg.token)
      setCostPerSale(String(cfg.costPerSale || 35))
    }
  }, [])

  const headers = useCallback(
    () => ({ 'x-tiktok-token': token, 'Content-Type': 'application/json' }),
    [token]
  )

  const fetchAll = useCallback(async () => {
    if (!token) { setShowConfig(true); return }
    setLoading(true)
    setError('')

    try {
      // 1. Busca BCs
      const bcRes = await fetch('/api/tiktok/bcs', { headers: headers() })
      const bcData = await bcRes.json()
      if (bcData.code !== 0) throw new Error(bcData.message || 'Erro ao buscar BCs')

      const bcList = bcData.data?.list || []
      const results: BCCard[] = []

      const end = new Date()
      const start = new Date()
      start.setDate(start.getDate() - period)
      const fmt = (d: Date) => d.toISOString().split('T')[0]

      for (const bc of bcList) {
        // 2. Advertisers da BC
        const advRes = await fetch(`/api/tiktok/advertisers?bc_id=${bc.bc_id}`, { headers: headers() })
        const advData = await advRes.json()
        const advList = advData.data?.list || []

        const advertisers: Advertiser[] = []

        for (const adv of advList.slice(0, 10)) {
          // 3. Report de cada advertiser
          const rRes = await fetch(
            `/api/tiktok/report?advertiser_id=${adv.advertiser_id}&start_date=${fmt(start)}&end_date=${fmt(end)}`,
            { headers: headers() }
          )
          const rData = await rRes.json()
          const rows = rData.data?.list || []

          const spend = rows.reduce((a: number, r: any) => a + parseFloat(r.metrics?.spend || 0), 0)
          const revenue = rows.reduce((a: number, r: any) => a + parseFloat(r.metrics?.total_purchase_value || 0), 0)
          const conversions = rows.reduce((a: number, r: any) => a + parseInt(r.metrics?.purchase || 0), 0)

          // 4. Conta campanhas
          const cRes = await fetch(`/api/tiktok/campaigns?advertiser_id=${adv.advertiser_id}`, { headers: headers() })
          const cData = await cRes.json()
          const campaign_count = cData.data?.list?.length || 0

          advertisers.push({
            advertiser_id: adv.advertiser_id,
            name: adv.name,
            status: adv.status,
            spend,
            revenue,
            conversions,
            campaign_count,
          })
        }

        results.push({
          bc_id: bc.bc_id,
          name: bc.name,
          advertisers,
          total_spend: advertisers.reduce((a, x) => a + x.spend, 0),
          total_revenue: advertisers.reduce((a, x) => a + x.revenue, 0),
          total_conversions: advertisers.reduce((a, x) => a + x.conversions, 0),
        })
      }

      setBcs(results)
    } catch (e: any) {
      setError(e.message || 'Erro desconhecido')
    } finally {
      setLoading(false)
    }
  }, [token, period, headers])

  const handleSaveConfig = () => {
    saveConfig({ token, costPerSale: parseFloat(costPerSale) || 0 })
    setShowConfig(false)
  }

  const openDashboard = (advId: string, advName: string) => {
    saveConfig({ token, costPerSale: parseFloat(costPerSale) || 0, advId, advName })
    router.push(`/dashboard?adv=${advId}`)
  }

  const totalSpend = bcs.reduce((a, b) => a + b.total_spend, 0)
  const totalRevenue = bcs.reduce((a, b) => a + b.total_revenue, 0)
  const totalConv = bcs.reduce((a, b) => a + b.total_conversions, 0)
  const costPs = parseFloat(costPerSale) || 0
  const totalProfit = totalRevenue - totalSpend - (costPs * totalConv)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', padding: '2rem 1.5rem' }}>
      {/* Header */}
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div className="fade-up" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Zap size={18} color="var(--red)" />
              <span style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.5px' }}>AdFlow</span>
              <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace', marginLeft: 4 }}>v1.0</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text2)' }}>Visão geral das suas Business Centers</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {/* Period tabs */}
            <div style={{ display: 'flex', background: 'var(--bg2)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius)', padding: 3, gap: 2 }}>
              {[7, 14, 30].map(d => (
                <button
                  key={d}
                  onClick={() => setPeriod(d)}
                  style={{
                    padding: '4px 12px', borderRadius: 6, border: 'none', cursor: 'pointer',
                    background: period === d ? 'var(--bg3)' : 'transparent',
                    color: period === d ? 'var(--text)' : 'var(--text2)',
                    fontSize: 12, fontFamily: 'DM Sans, sans-serif',
                    boxShadow: period === d ? '0 0 0 0.5px var(--border2)' : 'none',
                  }}
                >{d}d</button>
              ))}
            </div>

            <button onClick={() => setShowConfig(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'transparent', color: 'var(--text2)', fontSize: 12, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif' }}>
              <Settings size={13} /> Config
            </button>

            <button
              onClick={fetchAll}
              disabled={loading}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 'var(--radius)', border: 'none', background: 'var(--red)', color: 'white', fontSize: 12, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, fontFamily: 'DM Sans, sans-serif', fontWeight: 500 }}
            >
              <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
              {loading ? 'Carregando...' : 'Sincronizar'}
            </button>
          </div>
        </div>

        {/* Global summary strip */}
        {bcs.length > 0 && (
          <div className="fade-up-1" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: '1.5rem' }}>
            {[
              { label: 'GASTO TOTAL', value: brl(totalSpend), icon: <DollarSign size={12} /> },
              { label: 'RECEITA TOTAL', value: brl(totalRevenue), icon: <TrendingUp size={12} /> },
              { label: 'LUCRO ESTIMADO', value: brl(totalProfit), icon: <BarChart2 size={12} />, highlight: true, positive: totalProfit >= 0 },
              { label: 'CONVERSÕES', value: totalConv.toLocaleString('pt-BR'), icon: <ShoppingBag size={12} /> },
            ].map((m, i) => (
              <div key={i} style={{
                background: 'var(--bg2)', border: `0.5px solid ${m.highlight ? (m.positive ? 'rgba(74,222,128,0.3)' : 'rgba(226,75,74,0.3)') : 'var(--border)'}`,
                borderRadius: 'var(--radius-lg)', padding: '0.875rem 1rem',
                borderLeft: m.highlight ? `2px solid ${m.positive ? 'var(--green)' : 'var(--red)'}` : undefined,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text2)', letterSpacing: '0.05em', marginBottom: 6 }}>
                  {m.icon} {m.label}
                </div>
                <div style={{ fontSize: 20, fontWeight: 500, color: m.highlight ? (m.positive ? 'var(--green)' : 'var(--red)') : 'var(--text)' }}>
                  {m.value}
                </div>
                {m.highlight && costPs > 0 && (
                  <div style={{ fontSize: 10, color: 'var(--text2)', marginTop: 3 }}>custo R${costPs}/venda aplicado</div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'var(--red-dim)', border: '0.5px solid rgba(226,75,74,0.3)', borderRadius: 'var(--radius)', marginBottom: '1rem', fontSize: 13, color: '#fca5a5' }}>
            <AlertCircle size={14} /> {error}
          </div>
        )}

        {/* Empty state */}
        {!loading && bcs.length === 0 && !error && (
          <div className="fade-up-2" style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text2)' }}>
            <Zap size={32} color="var(--text3)" style={{ margin: '0 auto 1rem' }} />
            <div style={{ fontSize: 15, marginBottom: 8, color: 'var(--text)' }}>Configure seu token e sincronize</div>
            <div style={{ fontSize: 13 }}>Suas Business Centers aparecerão aqui com resumo de gasto, receita e lucro.</div>
            <button onClick={() => setShowConfig(true)} style={{ marginTop: '1.5rem', padding: '8px 20px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'transparent', color: 'var(--text)', fontSize: 13, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif' }}>
              Configurar token
            </button>
          </div>
        )}

        {/* BC Cards */}
        {bcs.map((bc, bi) => (
          <div key={bc.bc_id} className={`fade-up-${Math.min(bi + 2, 4)}`} style={{ marginBottom: '1.5rem' }}>
            {/* BC Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.625rem' }}>
              <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>BC</div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text)' }}>{bc.name}</div>
              <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>{bc.bc_id}</div>
              <div style={{ flex: 1, height: '0.5px', background: 'var(--border)', marginLeft: 4 }} />
              <div style={{ fontSize: 11, color: 'var(--text2)' }}>{bc.advertisers.length} conta{bc.advertisers.length !== 1 ? 's' : ''}</div>
            </div>

            {/* Advertisers grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 8 }}>
              {bc.advertisers.map(adv => {
                const profit = adv.revenue - adv.spend - (costPs * adv.conversions)
                const roas = adv.spend > 0 ? adv.revenue / adv.spend : 0
                const isGood = profit >= 0

                return (
                  <button
                    key={adv.advertiser_id}
                    onClick={() => openDashboard(adv.advertiser_id, adv.name)}
                    style={{
                      background: 'var(--bg2)', border: '0.5px solid var(--border)',
                      borderRadius: 'var(--radius-lg)', padding: '1rem', cursor: 'pointer',
                      textAlign: 'left', transition: 'border-color 0.15s, background 0.15s',
                      fontFamily: 'DM Sans, sans-serif',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border2)'; (e.currentTarget as HTMLElement).style.background = 'var(--bg3)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.background = 'var(--bg2)' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.875rem' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 2 }}>{adv.name}</div>
                        <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'DM Mono, monospace' }}>{adv.advertiser_id}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: 10, color: 'var(--text2)' }}>{adv.campaign_count} camp.</span>
                        <ChevronRight size={14} color="var(--text3)" />
                      </div>
                    </div>

                    {/* Mini metrics */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <div style={{ background: 'var(--bg)', borderRadius: 6, padding: '6px 8px' }}>
                        <div style={{ fontSize: 9, color: 'var(--text3)', letterSpacing: '0.05em', marginBottom: 2 }}>GASTO</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{brlShort(adv.spend)}</div>
                      </div>
                      <div style={{ background: 'var(--bg)', borderRadius: 6, padding: '6px 8px' }}>
                        <div style={{ fontSize: 9, color: 'var(--text3)', letterSpacing: '0.05em', marginBottom: 2 }}>RECEITA</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{brlShort(adv.revenue)}</div>
                      </div>
                      <div style={{ background: isGood ? 'rgba(74,222,128,0.07)' : 'rgba(226,75,74,0.07)', borderRadius: 6, padding: '6px 8px', border: `0.5px solid ${isGood ? 'rgba(74,222,128,0.15)' : 'rgba(226,75,74,0.15)'}` }}>
                        <div style={{ fontSize: 9, color: 'var(--text3)', letterSpacing: '0.05em', marginBottom: 2 }}>LUCRO</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: isGood ? 'var(--green)' : 'var(--red)' }}>{brlShort(profit)}</div>
                      </div>
                      <div style={{ background: 'var(--bg)', borderRadius: 6, padding: '6px 8px' }}>
                        <div style={{ fontSize: 9, color: 'var(--text3)', letterSpacing: '0.05em', marginBottom: 2 }}>ROAS</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: roas >= 2.5 ? 'var(--green)' : roas >= 1.5 ? 'var(--amber)' : 'var(--red)' }}>{roas.toFixed(2)}x</div>
                      </div>
                    </div>

                    <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text3)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>{adv.conversions} conversões</span>
                      <span style={{ flex: 1 }} />
                      <span style={{ color: 'var(--red)', fontSize: 11 }}>Abrir dashboard →</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Config Modal */}
      {showConfig && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' }}>
          <div style={{ background: 'var(--bg2)', border: '0.5px solid var(--border2)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', width: 380, maxWidth: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Configurações</div>
              <button onClick={() => setShowConfig(false)} style={{ background: 'none', border: 'none', color: 'var(--text2)', cursor: 'pointer' }}><X size={16} /></button>
            </div>

            {[
              { label: 'ACCESS TOKEN', hint: 'business-api.tiktok.com → Meu App → Access Token', type: 'password', val: token, set: setToken },
            ].map(f => (
              <div key={f.label} style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: 11, color: 'var(--text2)', letterSpacing: '0.05em', marginBottom: 6 }}>{f.label}</label>
                <input
                  type={f.type}
                  value={f.val}
                  onChange={e => f.set(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'var(--bg3)', color: 'var(--text)', fontSize: 13, fontFamily: 'DM Mono, monospace' }}
                />
                <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 4 }}>{f.hint}</div>
              </div>
            ))}

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: 11, color: 'var(--text2)', letterSpacing: '0.05em', marginBottom: 6 }}>CUSTO POR VENDA (produto + frete)</label>
              <input
                type="number"
                value={costPerSale}
                onChange={e => setCostPerSale(e.target.value)}
                placeholder="ex: 35.00"
                style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'var(--bg3)', color: 'var(--text)', fontSize: 13, fontFamily: 'DM Sans, sans-serif' }}
              />
              <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 4 }}>Usado para calcular lucro real em todas as contas</div>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setShowConfig(false)} style={{ padding: '7px 14px', borderRadius: 'var(--radius)', border: '0.5px solid var(--border2)', background: 'transparent', color: 'var(--text2)', fontSize: 13, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif' }}>Cancelar</button>
              <button onClick={handleSaveConfig} style={{ padding: '7px 16px', borderRadius: 'var(--radius)', border: 'none', background: 'var(--red)', color: 'white', fontSize: 13, cursor: 'pointer', fontFamily: 'DM Sans, sans-serif', fontWeight: 500 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
