import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'AdFlow — TikTok Ads Manager',
  description: 'Gerencie seus TikTok Ads com lucro real',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  )
}
