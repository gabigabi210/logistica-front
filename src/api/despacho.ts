import { config } from '../config'
import { ErroApi, requisitar } from './http'

export type StatusDespacho = 'pendente' | 'alocado' | 'coletado' | 'em_rota' | 'entregue' | 'cancelado'
export type StatusPedido = 'em_preparo' | 'saiu_para_entrega' | 'entregue' | 'cancelado'

export type Despacho = {
  id: string
  pedidoId: string
  entregadorId: string | null
  latitudeOrigem: number | null
  longitudeOrigem: number | null
  latitudeDestino: number
  longitudeDestino: number
  distanciaMetros: number | null
  freteCentavos: number | null
  status: StatusDespacho
  criadoEm: string
  atualizadoEm: string
  clienteId: string | null
}

export type Rastreio = {
  despachoId: string
  pedidoId: string
  status: StatusDespacho
  statusPedido: StatusPedido
  entregadorId: string | null
  entregadorNome: string | null
  latitudeAtual: number | null
  longitudeAtual: number | null
  posicaoRegistradaEm: string | null
  distanciaTotalMetros: number
  distanciaRestanteMetros: number
  progresso: number
  etaMin: number
}

/** Próximo passo da entrega que o entregador confirma. */
export type PassoEntregador = 'coletado' | 'em_rota' | 'entregue'

const base = () => `${config.despachoUrl}/api/v1/despachos`

/**
 * Despacho. Ele não confere token. No rastreio, repassa o token recebido só para o Tracking, que
 * exige CLIENTE, LOJA ou ADMIN para mostrar a última posição; a Frota é chamada sem ele.
 */
export const despacho = {
  /** Entrega em andamento do entregador, ou null se ele está livre. */
  async entregaAtual(entregadorId: string): Promise<Despacho | null> {
    try {
      return await requisitar<Despacho>(`${base()}/atual?entregador_id=${encodeURIComponent(entregadorId)}`)
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 404) return null
      throw erro
    }
  },

  rastrear: (pedidoId: string, token: string) =>
    requisitar<Rastreio>(`${base()}/rastreio?pedido_id=${encodeURIComponent(pedidoId)}`, { token }),

  avancar: (id: string, status: PassoEntregador) =>
    requisitar<Despacho>(`${base()}/${encodeURIComponent(id)}/status`, { metodo: 'PATCH', corpo: { status } }),
}
