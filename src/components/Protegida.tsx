import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { NOME_DO_PAPEL, paginaInicialDo, type Papel } from '../auth/jwt'
import { useSessao } from '../auth/sessao'
import { config } from '../config'

/** Mostra a tela só para quem está logado e, se `papeis` vier, só para esses papéis. */
export function Protegida({ papeis, children }: { papeis?: Papel[]; children: ReactNode }) {
  const { sessao, entrar } = useSessao()
  const local = useLocation()

  if (!sessao) {
    return (
      <section className="cartao cartao--centro">
        <h1>Entre para continuar</h1>
        <p className="mudo">Use a sua conta Zeppel. Depois do login você volta direto para esta tela.</p>
        <div className="acoes">
          <button type="button" className="botao" onClick={() => void entrar(`${local.pathname}${local.search}`)}>
            Entrar
          </button>
          <a className="botao botao--secundario" href={config.cadastroUrl}>
            Criar conta
          </a>
        </div>
      </section>
    )
  }

  if (papeis && !papeis.includes(sessao.usuario.papel)) {
    return (
      <section className="cartao cartao--centro">
        <h1>Esta área não é para o seu perfil</h1>
        <p className="mudo">
          Você entrou como <b>{NOME_DO_PAPEL[sessao.usuario.papel]}</b>. Esta tela é de{' '}
          {papeis.map((p) => NOME_DO_PAPEL[p]).join(' ou ')}.
        </p>
        <Link className="botao" to={paginaInicialDo(sessao.usuario.papel)}>
          Ir para a minha área
        </Link>
      </section>
    )
  }

  return children
}
