import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { caminhoSeguro } from '../auth/oauth'
import { useSessao } from '../auth/sessao'

/**
 * /entrar: começa o login sem clique. Serve para o sistema principal mandar o usuário para cá
 * (ex.: /entrar?voltar=/acompanhar/123); se ele já tem sessão na Identidade, volta logado.
 */
export function EntrarAgora() {
  const { entrar } = useSessao()
  const [params] = useSearchParams()
  const iniciado = useRef(false)

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    void entrar(caminhoSeguro(params.get('voltar')) ?? '/')
  }, [entrar, params])

  return (
    <section className="cartao cartao--centro" aria-busy="true">
      <h1>Indo para o login…</h1>
      <p className="mudo">Você vai entrar com a sua conta Zeppel.</p>
    </section>
  )
}
