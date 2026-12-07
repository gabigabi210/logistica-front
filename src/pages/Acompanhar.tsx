import { useCallback, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { despacho, type Rastreio, type StatusDespacho, type StatusPedido } from '../api/despacho'
import { ErroApi } from '../api/http'
import { useSessaoAtiva, useTratarErro } from '../auth/sessao'
import { Etapas } from '../components/Etapas'
import { config } from '../config'
import { distancia, hora, linkDoMapa } from '../formatos'
import { useAtualizacaoPeriodica } from '../useAtualizacaoPeriodica'

const ETAPAS = ['Em preparo', 'Saiu para entrega', 'Entregue']
const INDICE_ETAPA: Record<StatusPedido, number> = { em_preparo: 0, saiu_para_entrega: 1, entregue: 2, cancelado: 0 }

const TITULO: Record<StatusDespacho, string> = {
  pendente: 'Procurando um entregador',
  alocado: 'Entregador a caminho da loja',
  coletado: 'Pedido coletado pelo entregador',
  em_rota: 'Seu pedido está a caminho',
  entregue: 'Pedido entregue',
  cancelado: 'Entrega cancelada',
}

const FINAIS: StatusDespacho[] = ['entregue', 'cancelado']

/** Acompanhamento do pedido pelo cliente: /acompanhar/:pedidoId (o sistema principal pode linkar direto). */
export function Acompanhar() {
  const { pedidoId } = useParams()
  const navegar = useNavigate()
  const tratarErro = useTratarErro()
  const { token } = useSessaoAtiva()
  const [rastreio, setRastreio] = useState<Rastreio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null)
  const [pedidoAtual, setPedidoAtual] = useState(pedidoId)

  // Trocou de pedido: limpa o que era do anterior.
  if (pedidoAtual !== pedidoId) {
    setPedidoAtual(pedidoId)
    setRastreio(null)
    setErro(null)
    setAtualizadoEm(null)
  }

  const carregar = useCallback(async () => {
    if (!pedidoId) return
    try {
      // O token vai para o Despacho repassar ao Tracking (última posição do entregador)
      setRastreio(await despacho.rastrear(pedidoId, token))
      setErro(null)
      setAtualizadoEm(new Date())
    } catch (e) {
      setRastreio(null)
      setErro(
        e instanceof ErroApi && e.status === 404
          ? 'Não há entrega para este pedido. Confira o número ou aguarde a loja liberar o pedido.'
          : tratarErro(e),
      )
    }
  }, [pedidoId, token, tratarErro])

  const terminou = rastreio != null && FINAIS.includes(rastreio.status)
  useAtualizacaoPeriodica(carregar, config.intervaloAtualizacaoMs, Boolean(pedidoId) && !terminou)

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valor = String(new FormData(evento.currentTarget).get('pedido') ?? '').trim()
    if (valor) navegar(`/acompanhar/${encodeURIComponent(valor)}`)
  }

  const porcentagem = rastreio ? Math.round(Math.min(Math.max(rastreio.progresso, 0), 1) * 100) : 0

  return (
    <>
      <section className="cartao">
        <h1>Acompanhar pedido</h1>
        <form className="busca" onSubmit={buscar} role="search">
          <label className="sr" htmlFor="pedido">
            Número do pedido
          </label>
          <input id="pedido" name="pedido" placeholder="Número do pedido" defaultValue={pedidoId ?? ''} key={pedidoId} required />
          <button type="submit" className="botao">
            Acompanhar
          </button>
        </form>
      </section>

      {erro ? (
        <p className="recado recado--erro" role="alert">
          {erro}
        </p>
      ) : null}
      {pedidoId && !rastreio && !erro ? <p className="mudo">Buscando o pedido {pedidoId}…</p> : null}

      {rastreio ? (
        <section className="cartao" aria-labelledby="titulo-rastreio">
          <div className="cartao__topo">
            <div>
              <h2 id="titulo-rastreio">{TITULO[rastreio.status]}</h2>
              <p className="mudo">Pedido {rastreio.pedidoId}</p>
            </div>
            {rastreio.status === 'em_rota' || rastreio.status === 'coletado' ? (
              <span className="eta">
                ~{rastreio.etaMin} min
                <small>previsão</small>
              </span>
            ) : null}
          </div>

          {rastreio.status === 'cancelado' ? (
            <p className="erro">Esta entrega foi cancelada. Fale com a loja para saber mais.</p>
          ) : (
            <Etapas
              etapas={ETAPAS}
              atual={INDICE_ETAPA[rastreio.statusPedido]}
              concluido={rastreio.status === 'entregue'}
              rotulo="Andamento do pedido"
            />
          )}

          {rastreio.status !== 'cancelado' ? (
            <div
              className={rastreio.status === 'entregue' ? 'barra barra--concluida' : 'barra'}
              role="progressbar"
              aria-label="Progresso da entrega"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={porcentagem}
            >
              <span style={{ width: `${porcentagem}%` }} />
            </div>
          ) : null}

          <dl className="dados">
            <div>
              <dt>Entregador</dt>
              <dd>{rastreio.entregadorNome ?? (rastreio.entregadorId ? 'Entregador Zeppel' : 'Ainda não definido')}</dd>
            </div>
            <div>
              <dt>Falta</dt>
              <dd>{distancia(rastreio.distanciaRestanteMetros)}</dd>
            </div>
            <div>
              <dt>Percurso total</dt>
              <dd>{distancia(rastreio.distanciaTotalMetros)}</dd>
            </div>
            {rastreio.latitudeAtual != null && rastreio.longitudeAtual != null ? (
              <div>
                <dt>Última posição ({hora(rastreio.posicaoRegistradaEm)})</dt>
                <dd>
                  <a href={linkDoMapa(rastreio.latitudeAtual, rastreio.longitudeAtual)} target="_blank" rel="noreferrer">
                    Ver no mapa
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>
          <p className="mudo pequeno">
            {terminou ? 'Entrega encerrada.' : `Atualiza sozinho. Última atualização às ${hora(atualizadoEm)}.`}
          </p>
        </section>
      ) : null}
    </>
  )
}
