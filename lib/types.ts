export interface BC {
  bc_id: string
  name: string
  advertiser_count: number
  total_spend: number
  total_revenue: number
  total_conversions: number
}

export interface Campaign {
  id: string
  name: string
  status: 'ENABLE' | 'DISABLE' | string
  spend: number
  revenue: number
  conversions: number
  impressions: number
  clicks: number
  ctr: number
}

export interface Config {
  token: string
  advId: string
  advName: string
  costPerSale: number
}
