/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FROTA_URL?: string
  readonly VITE_TRACKING_URL?: string
  readonly VITE_DESPACHO_URL?: string
  readonly VITE_IDENTIDADE_AUTH_URL?: string
  readonly VITE_IDENTIDADE_CLIENT_ID?: string
  readonly VITE_IDENTIDADE_CADASTRO_URL?: string
  readonly VITE_INTERVALO_ATUALIZACAO_MS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
