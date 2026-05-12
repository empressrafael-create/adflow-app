import { NextRequest, NextResponse } from 'next/server'

const TIKTOK = 'https://business-api.tiktok.com/open_api/v1.3'

export async function GET(req: NextRequest) {
  const token = req.headers.get('x-tiktok-token')
  if (!token) return NextResponse.json({ error: 'Token ausente' }, { status: 401 })

  try {
    const res = await fetch(`${TIKTOK}/bc/get/?page_size=50`, {
      headers: { 'Access-Token': token },
    })
    const data = await res.json()
    return NextResponse.json(data)
  } catch (e) {
    return NextResponse.json({ error: 'Erro ao buscar BCs' }, { status: 500 })
  }
}
