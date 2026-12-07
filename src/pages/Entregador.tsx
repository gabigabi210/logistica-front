import { useCallback, useEffect, useRef, useState } from 'react'
import { despacho, type Despacho, type PassoEntregador, type StatusDespacho } from '../api/despacho'
import { frota, NOME_DO_STATUS, type Entregador as DadosEntregador, type StatusEntregador } from '../api/frota'
import { ErroApi } from '../api/http'
import { tracking } from '../api/tracking'
import { useSessaoAtiva, useTratarErro } from '../auth/sessao'
import { Etapas } from '../components/Etapas'
import { config } from '../config'
import { distancia, hora, linkDoMapa, reais, saudacao } from '../formatos'
import { pontosDoTrajeto, posicaoAtual } from '../trajeto'
import { useAtualizacaoPeriodica } from '../useAtualizacaoPeriodica'

const ETAPAS = ['Ir até a loja', 'Pedido coletado', 'A caminho do cliente', 'Entregue']
const INDICE_ETAPA: Record<StatusDespacho, number> = {
  pendente: 0,
  alocado: 0,
  coletado: 1,
  em_rota: 2,
  entregue: 3,
  cancelado: 0,
}

const PROXIMO_PASSO: Partial<Record<StatusDespacho, { status: PassoEntregador; rotulo: string }>> = {
  alocado: { status: 'coletado', rotulo: 'Confirmar coleta' },
  coletado: { status: 'em_rota', rotulo: 'Saí para a entrega' },
  em_rota: { status: 'entregue', rotulo: 'Confirmar entrega' },
}

/** Pontos e intervalo da simulação de trajeto (demonstração sem GPS). */
export const PASSOS_SIMULACAO = 8
export const ATUALIZACAO_PERFIL_MS = 30_000
export const INTERVALO_SIMULACAO_MS = 2000

/** Área do entregador: o id é o `sub` do token, nunca digitado. */
export function Entregador() {
  const { usuario, token } = useSessaoAtiva()
  const tratarErro = useTratarErro()
  const id = usuario.id

  const [perfil, setPerfil] = useState<DadosEntregador | null>(null)
  const [erroPerfil, setErroPerfil] = useState<string | null>(null)
  const [entrega, setEntrega] = useState<Despacho | null | undefined>(undefined)
  const [erroEntrega, setErroEntrega] = useState<string | null>(null)
  const [trabalhando, setTrabalhando] = useState(false)
  const [recado, setRecado] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [ultimaPosicao, setUltimaPosicao] = useState<Date | null>(null)
  const [simulacao, setSimulacao] = useState<{ enviados: number; total: number } | null>(null)
  const simulador = useRef<number | undefined>(undefined)
  const chaveEntrega = useRef<string | undefined>(undefined)

  const carregarPerfil = useCallback(async () => {
    try {
      setPerfil(await frota.buscar(id, token))
      setErroPerfil(null)
    } catch (e) {
      setErroPerfil(
        e instanceof ErroApi && e.status === 404
          ? 'Não encontramos o seu cadastro de entregador. Ele vem do seu perfil na Zeppel: fale com o admin da frota.'
          : tratarErro(e),
      )
    }
  }, [id, token, tratarErro])

  const carregarEntrega = useCallback(async () => {
    try {
      const atual = await despacho.entregaAtual(id)
      setEntrega(atual)
      setErroEntrega(null)
      // Quando o Despacho aloca ou conclui uma entrega, o status na Frota também muda.
      const chave = atual ? `${atual.id}:${atual.status}` : 'nenhuma'
      if (chaveEntrega.current !== undefined && chaveEntrega.current !== chave) {
        setRecado(null)
        void carregarPerfil()
      }
      chaveEntrega.current = chave
    } catch (e) {
      setErroEntrega(tratarErro(e))
    }
  }, [id, carregarPerfil, tratarErro])

  // O perfil também muda por fora (o admin ativa/desativa); a entrega muda a cada passo.
  useAtualizacaoPeriodica(carregarPerfil, ATUALIZACAO_PERFIL_MS)
  useAtualizacaoPeriodica(carregarEntrega, config.intervaloAtualizacaoMs)

  const pararSimulacao = useCallback(() => {
    window.clearInterval(simulador.current)
    simulador.current = undefined
    setSimulacao(null)
  }, [])
  useEffect(() => () => window.clearInterval(simulador.current), [])

  async function mudarStatus(status: StatusEntregador) {
    setTrabalhando(true)
    setRecado(null)
    try {
      setPerfil(await frota.alterarStatus(id, status, token))
      setRecado({
        tipo: 'ok',
        texto: status === 'disponivel' ? 'Você está disponível para receber entregas.' : 'Você saiu da fila de entregas.',
      })
    } catch (e) {
      setRecado({ tipo: 'erro', texto: tratarErro(e) })
    } finally {
      setTrabalhando(false)
    }
  }

  async function avancar(atual: Despacho, passo: PassoEntregador) {
    setTrabalhando(true)
    setRecado(null)
    try {
      const atualizado = await despacho.avancar(atual.id, passo)
      if (passo === 'entregue') {
        pararSimulacao()
        setEntrega(null)
        setRecado({ tipo: 'ok', texto: `Entrega do pedido ${atualizado.pedidoId} concluída. Bom trabalho!` })
        await carregarPerfil()
      } else {
        setEntrega(atualizado)
      }
      chaveEntrega.current = passo === 'entregue' ? 'nenhuma' : `${atualizado.id}:${atualizado.status}`
    } catch (e) {
      setRecado({ tipo: 'erro', texto: tratarErro(e) })
      void carregarEntrega()
    } finally {
      setTrabalhando(false)
    }
  }

  async function enviarPosicao(atual: Despacho) {
    setRecado(null)
    try {
      const ponto = await posicaoAtual()
      await tracking.enviarLocalizacao(atual.id, ponto.latitude, ponto.longitude, token)
      setUltimaPosicao(new Date())
    } catch (e) {
      setRecado({ tipo: 'erro', texto: e instanceof ErroApi ? tratarErro(e) : (e as Error).message })
    }
  }

  function simularTrajeto(atual: Despacho) {
    if (atual.latitudeOrigem == null || atual.longitudeOrigem == null) return
    pararSimulacao()
    const pontos = pontosDoTrajeto(
      { latitude: atual.latitudeOrigem, longitude: atual.longitudeOrigem },
      { latitude: atual.latitudeDestino, longitude: atual.longitudeDestino },
      PASSOS_SIMULACAO,
    )
    let proximo = 0
    const enviar = () => {
      const ponto = pontos[proximo]
      proximo += 1
      const terminou = proximo >= pontos.length
      if (terminou) {
        window.clearInterval(simulador.current)
        simulador.current = undefined
      }
      setSimulacao(terminou ? null : { enviados: proximo, total: pontos.length })
      tracking.enviarLocalizacao(atual.id, ponto.latitude, ponto.longitude, token).then(
        () => setUltimaPosicao(new Date()),
        (e: unknown) => {
          pararSimulacao()
          setRecado({ tipo: 'erro', texto: tratarErro(e) })
        },
      )
    }
    setSimulacao({ enviados: 0, total: pontos.length })
    simulador.current = window.setInterval(enviar, INTERVALO_SIMULACAO_MS)
    enviar()
  }

  const passo = entrega ? PROXIMO_PASSO[entrega.status] : undefined
  const podeEnviarPosicao = entrega?.status === 'coletado' || entrega?.status === 'em_rota'

  return (
    <>
      <section className="cartao">
        <div className="cartao__topo">
          <div>
            <h1>{perfil ? saudacao(perfil.nome) : 'Área do entregador'}</h1>
            {perfil ? (
              <p className="mudo">
                {perfil.veiculo}
                {perfil.placa ? ` · ${perfil.placa}` : ''}
              </p>
            ) : null}
          </div>
          {perfil ? <span className={`etiqueta etiqueta--${perfil.status}`}>{NOME_DO_STATUS[perfil.status]}</span> : null}
        </div>

        {erroPerfil ? (
          <p className="erro" role="alert">
            {erroPerfil}
          </p>
        ) : null}
        {!perfil && !erroPerfil ? <p className="mudo">Carregando o seu cadastro…</p> : null}

        {perfil?.status === 'inativo' ? (
          <div className="acoes">
            <button type="button" className="botao" disabled={trabalhando} onClick={() => void mudarStatus('disponivel')}>
              Ficar disponível
            </button>
            <span className="mudo">Você só recebe entregas quando está disponível.</span>
          </div>
        ) : null}
        {perfil?.status === 'disponivel' ? (
          <div className="acoes">
            <button
              type="button"
              className="botao botao--secundario"
              disabled={trabalhando}
              onClick={() => void mudarStatus('inativo')}
            >
              Pausar (ficar inativo)
            </button>
            <span className="mudo">Aguardando uma entrega…</span>
          </div>
        ) : null}
        {perfil?.status === 'ocupado' ? <p className="mudo">Você está em uma entrega.</p> : null}
      </section>

      {recado ? (
        <p className={recado.tipo === 'ok' ? 'recado recado--ok' : 'recado recado--erro'} role={recado.tipo === 'erro' ? 'alert' : 'status'}>
          {recado.texto}
        </p>
      ) : null}

      <section className="cartao" aria-labelledby="titulo-entrega">
        <h2 id="titulo-entrega">Entrega atual</h2>
        {erroEntrega ? (
          <p className="erro" role="alert">
            {erroEntrega}
          </p>
        ) : null}
        {entrega === undefined && !erroEntrega ? <p className="mudo">Procurando a sua entrega…</p> : null}
        {entrega === null ? <p className="vazio">Nenhuma entrega no momento.</p> : null}

        {entrega ? (
          <>
            <p>
              Pedido <b>{entrega.pedidoId}</b>
            </p>
            <Etapas etapas={ETAPAS} atual={INDICE_ETAPA[entrega.status]} rotulo="Etapas da entrega" />
            <dl className="dados">
              <div>
                <dt>Distância</dt>
                <dd>{distancia(entrega.distanciaMetros)}</dd>
              </div>
              <div>
                <dt>Frete</dt>
                <dd>{reais(entrega.freteCentavos)}</dd>
              </div>
              <div>
                <dt>Destino</dt>
                <dd>
                  <a href={linkDoMapa(entrega.latitudeDestino, entrega.longitudeDestino)} target="_blank" rel="noreferrer">
                    Ver no mapa
                  </a>
                </dd>
              </div>
            </dl>

            {passo ? (
              <div className="acoes">
                <button type="button" className="botao" disabled={trabalhando} onClick={() => void avancar(entrega, passo.status)}>
                  {passo.rotulo}
                </button>
              </div>
            ) : null}

            {podeEnviarPosicao ? (
              <div className="bloco">
                <h3>Localização</h3>
                <p className="mudo">
                  O cliente acompanha você pelas posições enviadas.
                  {ultimaPosicao ? ` Última enviada às ${hora(ultimaPosicao)}.` : ''}
                </p>
                <div className="acoes">
                  <button type="button" className="botao botao--secundario" onClick={() => void enviarPosicao(entrega)}>
                    Enviar minha localização
                  </button>
                  {simulacao ? (
                    <button type="button" className="botao botao--secundario" onClick={pararSimulacao}>
                      Parar simulação ({simulacao.enviados}/{simulacao.total})
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="botao botao--secundario"
                      disabled={entrega.latitudeOrigem == null || entrega.longitudeOrigem == null}
                      onClick={() => simularTrajeto(entrega)}
                    >
                      Simular trajeto
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>
    </>
  )
}
