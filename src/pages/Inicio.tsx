import { Navigate } from 'react-router-dom'
import { paginaInicialDo } from '../auth/jwt'
import { useSessao } from '../auth/sessao'
import { config } from '../config'

/** Tela inicial: quem já está logado vai direto para a sua área. */
export function Inicio() {
  const { sessao, entrar } = useSessao()
  if (sessao) return <Navigate to={paginaInicialDo(sessao.usuario.papel)} replace />

  return (
    <>
      <section className="faixa">
        <div>
          <h1>Entregas Zeppel</h1>
          <p>Acompanhe o seu pedido até a porta, faça as suas entregas e cuide da frota em um só lugar.</p>
        </div>
        <div className="acoes">
          <button type="button" className="botao" onClick={() => void entrar('/')}>
            Entrar
          </button>
          <a className="botao botao--secundario" href={config.cadastroUrl}>
            Criar conta
          </a>
        </div>
      </section>

      <section className="grade" aria-label="O que dá para fazer aqui">
        <article className="cartao">
          <span className="cartao__icone" aria-hidden>
            📦
          </span>
          <h2>Acompanhe o seu pedido</h2>
          <p className="mudo">Veja quem está levando, quanto falta e a previsão de chegada.</p>
        </article>
        <article className="cartao">
          <span className="cartao__icone" aria-hidden>
            🛵
          </span>
          <h2>Área do entregador</h2>
          <p className="mudo">Fique disponível, receba a entrega e confirme coleta e entrega.</p>
        </article>
        <article className="cartao">
          <span className="cartao__icone" aria-hidden>
            🗂️
          </span>
          <h2>Gestão da frota</h2>
          <p className="mudo">Cadastre entregadores, ative e desative e veja quem está em entrega.</p>
        </article>
      </section>
    </>
  )
}
