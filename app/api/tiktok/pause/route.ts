import { NextRequest, NextResponse } from 'next/server'

const TIKTOK = 'https://business-api.tiktok.com/open_api/v1.3'

export async function POST(req: NextRequest) {
  const token = req.headers.get('x-tiktok-token')
  if (!token) return NextResponse.json({ error: 'Token ausente' }, { status: 401 })

  try {
    const body = await req.json()
    const { advertiser_id, campaign_id, action } = body

    if (!advertiser_id || !campaign_id || !action)
      return NextResponse.json({ error: 'Parâmetros ausentes' }, { status: 400 })

    const operation_status = action === 'pause' ? 'DISABLE' : 'ENABLE'

    const res = await fetch(`${TIKTOK}/campaign/status/update/`, {
      method: 'POST',
      headers: {
        'Access-Token': token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        advertiser_id,
        campaign_ids: [campaign_id],
        operation_status,
      }),
    })

    const data = await res.json()

    if (data.code !== 0) {
      return NextResponse.json({ error: data.message || 'Erro na API TikTok' }, { status: 400 })
    }

    return NextResponse.json({ ok: true, operation_status })
  } catch {
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
