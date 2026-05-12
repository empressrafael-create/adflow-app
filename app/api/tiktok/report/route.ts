import { NextRequest, NextResponse } from 'next/server'

const TIKTOK = 'https://business-api.tiktok.com/open_api/v1.3'

export async function GET(req: NextRequest) {
  const token = req.headers.get('x-tiktok-token')
  const { searchParams } = new URL(req.url)
  const advertiser_id = searchParams.get('advertiser_id')
  const start_date = searchParams.get('start_date')
  const end_date = searchParams.get('end_date')

  if (!token) return NextResponse.json({ error: 'Token ausente' }, { status: 401 })
  if (!advertiser_id || !start_date || !end_date)
    return NextResponse.json({ error: 'Parâmetros ausentes' }, { status: 400 })

  try {
    const params = new URLSearchParams({
      advertiser_id,
      service_type: 'AUCTION',
      report_type: 'BASIC',
      data_level: 'AUCTION_CAMPAIGN',
      dimensions: JSON.stringify(['campaign_id']),
      metrics: JSON.stringify([
        'spend',
        'total_purchase_value',
        'purchase',
        'impressions',
        'clicks',
        'ctr',
        'cpc',
        'cpm',
      ]),
      start_date,
      end_date,
      page_size: '100',
    })

    const res = await fetch(`${TIKTOK}/report/integrated/get/?${params}`, {
      headers: { 'Access-Token': token },
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: 'Erro ao buscar relatório' }, { status: 500 })
  }
}
