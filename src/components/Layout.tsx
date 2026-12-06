import { Link, NavLink, Outlet } from 'react-router-dom'
import { NOME_DO_PAPEL } from '../auth/jwt'
import { useSessao } from '../auth/sessao'
import { config } from '../config'

export function Layout() {
  const { sessao, aviso, entrar, sair, limparAviso } = useSessao()
  const papel = sessao?.usuario.papel

  return (
    <div className="app">
      <header className="topo">
        <div className="topo__interno">
          <Link to="/" className="marca" aria-label="Zeppel Logística, página inicial">
            zeppel<span className="marca__sub">logística</span>
          </Link>
          <nav className="topo__nav" aria-label="Principal">
            {papel === 'ENTREGADOR' ? <NavLink to="/entregador">Minhas entregas</NavLink> : null}
            {papel === 'ADMIN' ? <NavLink to="/admin">Frota</NavLink> : null}
            {sessao ? <NavLink to="/acompanhar">Acompanhar pedido</NavLink> : null}
            {sessao ? (
              <>
                <span className="chip" title={`Conta ${sessao.usuario.id}`}>
                  {NOME_DO_PAPEL[sessao.usuario.papel]}
                </span>
                <button type="button" className="link" onClick={() => sair()}>
                  Sair
                </button>
              </>
            ) : (
              <>
                <a className="link" href={config.cadastroUrl}>
                  Criar conta
                </a>
                <button type="button" className="pilula" onClick={() => void entrar()}>
                  Entrar
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      {aviso ? (
        <div className="faixa-aviso" role="status">
          <span>{aviso}</span>
          <button type="button" className="link link--escuro" onClick={limparAviso} aria-label="Fechar aviso">
            ✕
          </button>
        </div>
      ) : null}

      <main className="conteudo">
        <Outlet />
      </main>
    </div>
  )
}
