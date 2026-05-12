import { NextRequest, NextResponse } from 'next/server'

const TIKTOK = 'https://business-api.tiktok.com/open_api/v1.3'

export async function GET(req: NextRequest) {
  const token = req.headers.get('x-tiktok-token')
  const { searchParams } = new URL(req.url)
  const advertiser_id = searchParams.get('advertiser_id')

  if (!token) return NextResponse.json({ error: 'Token ausente' }, { status: 401 })
  if (!advertiser_id) return NextResponse.json({ error: 'advertiser_id ausente' }, { status: 400 })

  try {
    const params = new URLSearchParams({
      advertiser_id,
      page_size: '100',
      fields: JSON.stringify(['campaign_id', 'campaign_name', 'status', 'budget', 'budget_mode']),
    })
    const res = await fetch(`${TIKTOK}/campaign/get/?${params}`, {
      headers: { 'Access-Token': token },
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: 'Erro ao buscar campanhas' }, { status: 500 })
  }
}
