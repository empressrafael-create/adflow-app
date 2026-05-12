# AdFlow — TikTok Ads Manager

Dashboard para gerenciar TikTok Ads com lucro real, pausa manual de campanhas e visão geral de Business Centers.

## Como rodar local

```bash
npm install
npm run dev
# Abre em http://localhost:3000
```

## Como fazer deploy no Vercel (grátis)

1. Crie conta em vercel.com
2. Instale o CLI: `npm i -g vercel`
3. Na pasta do projeto: `vercel deploy`
4. Pronto — URL pública gerada automaticamente

Ou conecte o repositório GitHub diretamente no painel do Vercel para deploy automático.

## Como pegar o Access Token do TikTok

1. Acesse https://business-api.tiktok.com
2. Crie um App (Developer Portal)
3. Em Scopes, habilite:
   - `Ads Management` (leitura + escrita)
   - `Reporting` (leitura)
4. Gere o Access Token longo (Long-Term Token)
5. Cole no campo de configurações do AdFlow

## Como pegar o Advertiser ID

- Acesse business.tiktok.com
- Canto superior direito → número da conta (ex: 7123456789)

## Fluxo de dados

```
Browser → /api/tiktok/* (Vercel Function) → TikTok API
```

O proxy no servidor resolve o problema de CORS.
Somente 2 endpoints usados:
- GET  /report/integrated/get  → métricas de cada campanha
- POST /campaign/status/update → pausar/ativar campanha

## Regras de pausa

O sistema calcula localmente (sem usar as regras nativas do TikTok):
- ROAS abaixo do mínimo → pausa
- CPA acima do máximo → pausa  
- Gastou X sem nenhuma conversão → pausa

Cada campanha é pausada individualmente via API.
