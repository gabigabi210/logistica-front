/** Erro de uma chamada aos serviços; `status` 0 quando o serviço nem respondeu. */
export class ErroApi extends Error {
  readonly status: number

  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.name = 'ErroApi'
    this.status = status
  }
}

type Opcoes = {
  metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  corpo?: unknown
  /** Access token da Identidade, enviado como Bearer. */
  token?: string
}

export const SEM_RESPOSTA =
  'Não foi possível falar com o serviço. No Render gratuito ele pode estar acordando (até 2 minutos): tente de novo.'

const MENSAGENS: Record<number, string> = {
  401: 'Sua sessão expirou. Entre de novo para continuar.',
  403: 'Seu perfil não tem permissão para esta operação.',
  404: 'Não encontrado.',
  503: 'Serviço indisponível no momento. Tente de novo em instantes.',
}

export function idDeCorrelacao(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `front-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

/** Os serviços da Logística respondem erros como {"erro": true, "mensagem": "..."}. */
export function mensagemDeErro(dados: unknown, status: number): string {
  if (dados && typeof dados === 'object') {
    for (const campo of ['mensagem', 'message', 'detail', 'error']) {
      const valor = (dados as Record<string, unknown>)[campo]
      if (typeof valor === 'string' && valor.trim()) return valor
    }
  }
  return MENSAGENS[status] ?? `O serviço respondeu com erro (HTTP ${status}).`
}

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto)
  } catch {
    return null
  }
}

export async function requisitar<T>(url: string, { metodo = 'GET', corpo, token }: Opcoes = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Correlation-Id': idDeCorrelacao() }
  if (corpo !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let resposta: Response
  try {
    resposta = await fetch(url, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  } catch {
    throw new ErroApi(0, SEM_RESPOSTA)
  }

  const texto = await resposta.text()
  const dados = texto ? lerJson(texto) : null
  if (!resposta.ok) throw new ErroApi(resposta.status, mensagemDeErro(dados, resposta.status))
  return dados as T
}
