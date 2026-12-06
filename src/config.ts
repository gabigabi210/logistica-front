/** Configuração do front, lida das variáveis VITE_* no momento do build (veja .env.example). */
export type Config = {
  frotaUrl: string
  trackingUrl: string
  despachoUrl: string
  authUrl: string
  clientId: string
  cadastroUrl: string
  intervaloAtualizacaoMs: number
}

type Ambiente = Partial<Record<keyof ImportMetaEnv, string | undefined>>

const semBarraNoFim = (url: string) => url.replace(/\/+$/, '')

const texto = (valor: string | undefined, padrao: string) => {
  const limpo = valor?.trim()
  return limpo ? limpo : padrao
}

export function lerConfig(env: Ambiente): Config {
  const intervalo = Number(env.VITE_INTERVALO_ATUALIZACAO_MS)
  return {
    frotaUrl: semBarraNoFim(texto(env.VITE_FROTA_URL, '/api/frota')),
    trackingUrl: semBarraNoFim(texto(env.VITE_TRACKING_URL, '/api/tracking')),
    despachoUrl: semBarraNoFim(texto(env.VITE_DESPACHO_URL, '/api/despacho')),
    authUrl: semBarraNoFim(texto(env.VITE_IDENTIDADE_AUTH_URL, 'https://identidade-auth-staging.onrender.com')),
    clientId: texto(env.VITE_IDENTIDADE_CLIENT_ID, 'delivery-app'),
    cadastroUrl: texto(env.VITE_IDENTIDADE_CADASTRO_URL, 'https://front-delivery-identidade.pages.dev/cadastro'),
    intervaloAtualizacaoMs: Number.isFinite(intervalo) && intervalo >= 1000 ? intervalo : 5000,
  }
}

export const config: Config = lerConfig(import.meta.env)
