import { useEffect, useRef } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { paginaInicialDo } from '../auth/jwt'
import { caminhoSeguro } from '../auth/oauth'
import { useSessao } from '../auth/sessao'

/**
 * /entrar?voltar=<tela>: entrada vinda do sistema principal (front da Identidade), por navegação
 * normal. Sem sessão aqui, começa o login (Authorization Code + PKCE) sem clique; a Identidade
 * reconhece a sessão SSO e devolve o código sem pedir a senha. Com sessão, só abre a tela.
 */
export function EntrarAgora() {
  const { sessao, entrar } = useSessao()
  const [params] = useSearchParams()
  const voltar = caminhoSeguro(params.get('voltar'))
  const iniciado = useRef(false)

  useEffect(() => {
    if (sessao || iniciado.current) return
    iniciado.current = true
    void entrar(voltar ?? '/')
  }, [sessao, entrar, voltar])

  if (sessao) return <Navigate to={voltar ?? paginaInicialDo(sessao.usuario.papel)} replace />

  return (
    <section className="cartao cartao--centro" aria-busy="true">
      <h1>Indo para o login…</h1>
      <p className="mudo">Você vai entrar com a sua conta Zeppel.</p>
    </section>
  )
}
