import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { paginaInicialDo } from '../auth/jwt'
import { caminhoSeguro, concluirLogin, ErroLogin } from '../auth/oauth'
import { useSessao } from '../auth/sessao'

/** /oauth/callback: a Identidade devolve o navegador aqui com o code do login. */
export function Callback() {
  const { iniciar, entrar } = useSessao()
  const local = useLocation()
  const navegar = useNavigate()
  const [erro, setErro] = useState<string | null>(null)
  // O code só vale uma vez: no StrictMode o efeito roda duas vezes, a ref impede a segunda troca.
  const iniciado = useRef(false)

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    concluirLogin(local.search)
      .then(({ sessao, voltarPara }) => {
        iniciar(sessao)
        navegar(caminhoSeguro(voltarPara) ?? paginaInicialDo(sessao.usuario.papel), { replace: true })
      })
      .catch((e: unknown) => {
        setErro(e instanceof ErroLogin ? e.message : 'Não foi possível concluir o login.')
      })
  }, [local.search, iniciar, navegar])

  if (erro) {
    return (
      <section className="cartao cartao--centro">
        <h1>Não deu para entrar</h1>
        <p className="erro" role="alert">
          {erro}
        </p>
        <div className="acoes">
          <button type="button" className="botao" onClick={() => void entrar('/')}>
            Tentar de novo
          </button>
          <Link className="botao botao--secundario" to="/">
            Voltar ao início
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="cartao cartao--centro" aria-busy="true">
      <h1>Entrando…</h1>
      <p className="mudo">Confirmando o seu login na Zeppel.</p>
    </section>
  )
}
