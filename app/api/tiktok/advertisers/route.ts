import { NextRequest, NextResponse } from 'next/server'

const TIKTOK = 'https://business-api.tiktok.com/open_api/v1.3'

export async function GET(req: NextRequest) {
  const token = req.headers.get('x-tiktok-token')
  const { searchParams } = new URL(req.url)
  const bc_id = searchParams.get('bc_id')

  if (!token) return NextResponse.json({ error: 'Token ausente' }, { status: 401 })
  if (!bc_id) return NextResponse.json({ error: 'bc_id ausente' }, { status: 400 })

  try {
    const params = new URLSearchParams({
      bc_id,
      page_size: '50',
      fields: JSON.stringify(['advertiser_id', 'name', 'status', 'currency']),
    })
    const res = await fetch(`${TIKTOK}/bc/advertiser/get/?${params}`, {
      headers: { 'Access-Token': token },
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ error: 'Erro ao buscar advertisers' }, { status: 500 })
  }
}
