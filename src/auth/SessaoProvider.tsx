import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  lerSessaoSalva,
  navegador,
  renovarSessao,
  salvarSessao,
  sessaoDaUrl,
  urlDeLogin,
  type Sessao,
} from './oauth'
import { ContextoSessao, SESSAO_EXPIRADA } from './sessao'

/** Renova o token um minuto antes de expirar (se houver refresh token). */
const ANTECEDENCIA_RENOVACAO_MS = 60_000
/** Limite do setTimeout do navegador (~24,8 dias). */
const MAIOR_ESPERA_MS = 2_147_483_647

function sessaoInicial(): Sessao | null {
  const daUrl = sessaoDaUrl()
  if (daUrl) {
    salvarSessao(daUrl)
    return daUrl
  }
  return lerSessaoSalva()
}

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(sessaoInicial)
  const [aviso, setAviso] = useState<string | null>(null)

  const iniciar = useCallback((nova: Sessao) => {
    salvarSessao(nova)
    setSessao(nova)
    setAviso(null)
  }, [])

  const sair = useCallback((recado?: string) => {
    salvarSessao(null)
    setSessao(null)
    setAviso(recado ?? null)
  }, [])

  const entrar = useCallback(async (voltarPara?: string) => {
    const destino = voltarPara ?? `${window.location.pathname}${window.location.search}`
    navegador.ir(await urlDeLogin(destino))
  }, [])

  const limparAviso = useCallback(() => setAviso(null), [])

  // Renova o token perto de expirar; sem refresh token, encerra a sessão quando expirar.
  useEffect(() => {
    if (!sessao) return
    const { expiraEm } = sessao.usuario
    const refreshToken = sessao.refreshToken
    const espera = refreshToken ? expiraEm - Date.now() - ANTECEDENCIA_RENOVACAO_MS : expiraEm - Date.now()
    const temporizador = window.setTimeout(
      () => {
        if (!refreshToken) {
          sair(SESSAO_EXPIRADA)
          return
        }
        renovarSessao(refreshToken).then(iniciar, () => sair(SESSAO_EXPIRADA))
      },
      Math.min(Math.max(espera, 0), MAIOR_ESPERA_MS),
    )
    return () => window.clearTimeout(temporizador)
  }, [sessao, iniciar, sair])

  const valor = useMemo(
    () => ({ sessao, aviso, entrar, sair, iniciar, limparAviso }),
    [sessao, aviso, entrar, sair, iniciar, limparAviso],
  )
  return <ContextoSessao.Provider value={valor}>{children}</ContextoSessao.Provider>
}

