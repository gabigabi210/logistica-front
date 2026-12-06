import { config } from '../config'
import { requisitar } from './http'

export type StatusEntregador = 'disponivel' | 'ocupado' | 'inativo'

export type Entregador = {
  id: string
  nome: string
  telefone: string
  veiculo: string
  placa: string | null
  status: StatusEntregador
  criadoEm: string
}

export type NovoEntregador = {
  /** Id da conta no Perfis da Identidade; sem ele a Frota gera um. */
  id?: string
  nome: string
  telefone: string
  veiculo: string
  placa?: string
}

export const NOME_DO_STATUS: Record<StatusEntregador, string> = {
  disponivel: 'Disponível',
  ocupado: 'Em entrega',
  inativo: 'Inativo',
}

const entregadores = () => `${config.frotaUrl}/api/v1/entregadores`
const doEntregador = (id: string) => `${entregadores()}/${encodeURIComponent(id)}`

/**
 * Frota: o único serviço da Logística que confere o token (no RBAC da Identidade).
 * ADMIN pode tudo; ENTREGADOR só lê o próprio cadastro e se coloca disponível ou inativo.
 */
export const frota = {
  /** Na primeira consulta de um id desconhecido a Frota importa o entregador do Perfis. */
  buscar: (id: string, token: string) => requisitar<Entregador>(doEntregador(id), { token }),

  listar: (status: StatusEntregador | undefined, token: string) =>
    requisitar<Entregador[]>(status ? `${entregadores()}?status=${status}` : entregadores(), { token }),

  cadastrar: (dados: NovoEntregador, token: string) =>
    requisitar<Entregador>(entregadores(), { metodo: 'POST', corpo: dados, token }),

  alterarStatus: (id: string, status: StatusEntregador, token: string) =>
    requisitar<Entregador>(`${doEntregador(id)}/status`, { metodo: 'PATCH', corpo: { status }, token }),

  /** A Frota não apaga: deixa o entregador inativo. */
  desativar: (id: string, token: string) => requisitar<void>(doEntregador(id), { metodo: 'DELETE', token }),
}
