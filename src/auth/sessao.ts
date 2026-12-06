import { createContext, useCallback, useContext } from 'react'
import { ErroApi } from '../api/http'
import type { Sessao } from './oauth'

export type ValorSessao = {
  sessao: Sessao | null
  /** Recado para o usuário, como "sua sessão expirou". */
  aviso: string | null
  entrar: (voltarPara?: string) => Promise<void>
  sair: (aviso?: string) => void
  iniciar: (sessao: Sessao) => void
  limparAviso: () => void
}

export const ContextoSessao = createContext<ValorSessao | null>(null)

export const SESSAO_EXPIRADA = 'Sua sessão expirou. Entre de novo para continuar.'

export function useSessao(): ValorSessao {
  const valor = useContext(ContextoSessao)
  if (!valor) throw new Error('useSessao precisa estar dentro de <SessaoProvider>')
  return valor
}

/** Sessão de uma tela protegida (a rota só a mostra com usuário logado). */
export function useSessaoAtiva(): Sessao {
  const { sessao } = useSessao()
  if (!sessao) throw new Error('Tela protegida aberta sem sessão')
  return sessao
}

/** Converte um erro em texto para a tela; token recusado (401) encerra a sessão. */
export function useTratarErro(): (erro: unknown) => string {
  const { sair } = useSessao()
  return useCallback(
    (erro: unknown) => {
      if (erro instanceof ErroApi) {
        if (erro.status === 401) sair(SESSAO_EXPIRADA)
        return erro.message
      }
      return 'Algo deu errado. Tente de novo.'
    },
    [sair],
  )
}
