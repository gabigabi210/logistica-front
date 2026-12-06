import { Link } from 'react-router-dom'

export function NaoEncontrada() {
  return (
    <section className="cartao cartao--centro">
      <h1>Página não encontrada</h1>
      <Link className="botao" to="/">
        Voltar ao início
      </Link>
    </section>
  )
}
