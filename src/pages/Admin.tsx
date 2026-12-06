import { useCallback, useState, type FormEvent } from 'react'
import { frota, NOME_DO_STATUS, type Entregador, type NovoEntregador, type StatusEntregador } from '../api/frota'
import { useSessaoAtiva, useTratarErro } from '../auth/sessao'
import { useAtualizacaoPeriodica } from '../useAtualizacaoPeriodica'

const ABAS: { rotulo: string; status?: StatusEntregador }[] = [
  { rotulo: 'Todos' },
  { rotulo: 'Disponíveis', status: 'disponivel' },
  { rotulo: 'Em entrega', status: 'ocupado' },
  { rotulo: 'Inativos', status: 'inativo' },
]

const VEICULOS = ['moto', 'bicicleta', 'carro', 'patinete']
export const ATUALIZACAO_LISTA_MS = 15_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Recado = { tipo: 'ok' | 'erro'; texto: string } | null

function campo(dados: FormData, nome: string): string {
  return String(dados.get(nome) ?? '').trim()
}

/** Painel do admin da frota (papel ADMIN). */
export function Admin() {
  const { token } = useSessaoAtiva()
  const tratarErro = useTratarErro()
  const [aba, setAba] = useState(0)
  const [lista, setLista] = useState<Entregador[] | null>(null)
  const [erroLista, setErroLista] = useState<string | null>(null)
  const [recado, setRecado] = useState<Recado>(null)
  const [trabalhando, setTrabalhando] = useState<string | null>(null)

  const status = ABAS[aba].status
  const carregar = useCallback(async () => {
    try {
      setLista(await frota.listar(status, token))
      setErroLista(null)
    } catch (e) {
      setErroLista(tratarErro(e))
    }
  }, [status, token, tratarErro])

  // A lista se atualiza sozinha (o Despacho muda quem está em entrega) e ao trocar de aba.
  useAtualizacaoPeriodica(carregar, ATUALIZACAO_LISTA_MS)

  function escolherAba(indice: number) {
    if (indice === aba) return
    setAba(indice)
    setLista(null)
    setErroLista(null)
  }

  async function executar(chave: string, acao: () => Promise<string>) {
    setTrabalhando(chave)
    setRecado(null)
    try {
      setRecado({ tipo: 'ok', texto: await acao() })
      await carregar()
      return true
    } catch (e) {
      setRecado({ tipo: 'erro', texto: tratarErro(e) })
      return false
    } finally {
      setTrabalhando(null)
    }
  }

  function ativar(entregador: Entregador) {
    void executar(entregador.id, async () => {
      await frota.alterarStatus(entregador.id, 'disponivel', token)
      return `${entregador.nome} está disponível.`
    })
  }

  function desativar(entregador: Entregador) {
    void executar(entregador.id, async () => {
      await frota.desativar(entregador.id, token)
      return `${entregador.nome} foi desativado.`
    })
  }

  async function cadastrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const dados = new FormData(formulario)
    const id = campo(dados, 'id')
    if (id && !UUID.test(id)) {
      setRecado({ tipo: 'erro', texto: 'O id do Perfis deve ser um UUID (ex.: 3fa85f64-5717-4562-b3fc-2c963f66afa6).' })
      return
    }
    const novo: NovoEntregador = {
      nome: campo(dados, 'nome'),
      telefone: campo(dados, 'telefone'),
      veiculo: campo(dados, 'veiculo'),
      ...(id ? { id } : {}),
      ...(campo(dados, 'placa') ? { placa: campo(dados, 'placa').toUpperCase() } : {}),
    }
    const deuCerto = await executar('cadastro', async () => {
      const criado = await frota.cadastrar(novo, token)
      return `${criado.nome} foi cadastrado (${NOME_DO_STATUS[criado.status].toLowerCase()}).`
    })
    if (deuCerto) formulario.reset()
  }

  async function importar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const id = campo(new FormData(formulario), 'idPerfis')
    if (!UUID.test(id)) {
      setRecado({ tipo: 'erro', texto: 'Informe o id (UUID) da conta do entregador no Perfis.' })
      return
    }
    const deuCerto = await executar('importacao', async () => {
      const entregador = await frota.buscar(id, token)
      return `${entregador.nome} está na frota (${NOME_DO_STATUS[entregador.status].toLowerCase()}).`
    })
    if (deuCerto) formulario.reset()
  }

  return (
    <>
      <section className="cartao">
        <div className="cartao__topo">
          <h1>Frota</h1>
          <button type="button" className="botao botao--secundario" onClick={() => void carregar()}>
            Atualizar
          </button>
        </div>
        <div className="abas" role="tablist" aria-label="Filtrar por status">
          {ABAS.map((item, i) => (
            <button
              key={item.rotulo}
              type="button"
              role="tab"
              aria-selected={i === aba}
              className={i === aba ? 'aba aba--ativa' : 'aba'}
              onClick={() => escolherAba(i)}
            >
              {item.rotulo}
            </button>
          ))}
        </div>

        {erroLista ? (
          <p className="erro" role="alert">
            {erroLista}
          </p>
        ) : null}
        {lista === null && !erroLista ? <p className="mudo">Carregando…</p> : null}
        {lista?.length === 0 ? <p className="vazio">Nenhum entregador aqui.</p> : null}
        {lista && lista.length > 0 ? (
          <ul className="lista" aria-label="Entregadores">
            {lista.map((e) => (
              <li key={e.id} className="item">
                <div className="item__info">
                  <b>{e.nome}</b>
                  <span className="mudo">
                    {e.veiculo}
                    {e.placa ? ` · ${e.placa}` : ''} · {e.telefone}
                  </span>
                </div>
                <span className={`etiqueta etiqueta--${e.status}`}>{NOME_DO_STATUS[e.status]}</span>
                {e.status === 'inativo' ? (
                  <button type="button" className="botao botao--pequeno" disabled={trabalhando === e.id} onClick={() => ativar(e)}>
                    Ativar
                  </button>
                ) : null}
                {e.status === 'disponivel' ? (
                  <button
                    type="button"
                    className="botao botao--pequeno botao--secundario"
                    disabled={trabalhando === e.id}
                    onClick={() => desativar(e)}
                  >
                    Desativar
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {recado ? (
        <p className={recado.tipo === 'ok' ? 'recado recado--ok' : 'recado recado--erro'} role={recado.tipo === 'erro' ? 'alert' : 'status'}>
          {recado.texto}
        </p>
      ) : null}

      <div className="grade grade--larga">
        <section className="cartao" aria-labelledby="titulo-cadastro">
          <h2 id="titulo-cadastro">Novo entregador</h2>
          <form className="formulario" onSubmit={(e) => void cadastrar(e)}>
            <label>
              Nome
              <input name="nome" required autoComplete="off" />
            </label>
            <label>
              Telefone
              <input name="telefone" required inputMode="tel" autoComplete="off" />
            </label>
            <label>
              Veículo
              <select name="veiculo" defaultValue="moto">
                {VEICULOS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Placa <span className="mudo">(opcional)</span>
              </span>
              <input name="placa" autoComplete="off" />
            </label>
            <label>
              <span>
                Id no Perfis <span className="mudo">(opcional)</span>
              </span>
              <input name="id" placeholder="UUID da conta do entregador" autoComplete="off" />
            </label>
            <button type="submit" className="botao" disabled={trabalhando === 'cadastro'}>
              Cadastrar
            </button>
          </form>
        </section>

        <section className="cartao" aria-labelledby="titulo-importar">
          <h2 id="titulo-importar">Trazer do Perfis</h2>
          <p className="mudo">
            O cadastro do entregador é da Identidade. Informe o id da conta e a Frota copia o necessário. Ele entra
            inativo até ser ativado.
          </p>
          <form className="formulario" onSubmit={(e) => void importar(e)}>
            <label>
              Id da conta
              <input name="idPerfis" required placeholder="UUID" autoComplete="off" />
            </label>
            <button type="submit" className="botao" disabled={trabalhando === 'importacao'}>
              Trazer para a frota
            </button>
          </form>
        </section>
      </div>
    </>
  )
}
