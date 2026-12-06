import { config as configPadrao, type Config } from '../config'
import { usuarioDoToken, type Usuario } from './jwt'
import { aleatorio, gerarChallenge } from './pkce'

/**
 * Login na Identidade (Equipe 1) por OAuth 2.0 Authorization Code + PKCE.
 *
 * 1. "Entrar" leva o navegador para /v1/oauth/autorizar, a tela de login da Identidade;
 * 2. a Identidade devolve o navegador para /oauth/callback deste front com ?code=...&state=...;
 * 3. o front troca o code pelo access token em /v1/oauth/tokens.
 *
 * O user_id é a claim `sub` do token; o front nunca pede o id ao usuário.
 */

export type Sessao = {
  token: string
  refreshToken?: string
  usuario: Usuario
}

const CHAVE_LOGIN = 'logistica.oauth'
const CHAVE_SESSAO = 'logistica.sessao'

type LoginPendente = { state: string; verifier: string; voltarPara: string }

export class ErroLogin extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroLogin'
  }
}

/** Para onde a Identidade devolve o navegador; precisa estar cadastrado no client_id. */
export function redirectUri(origem = window.location.origin): string {
  return `${origem}/oauth/callback`
}

/** Só caminhos deste front: evita que um "voltarPara" leve o usuário a outro site. */
export function caminhoSeguro(caminho: string | null | undefined): string | null {
  if (!caminho || !caminho.startsWith('/') || caminho.startsWith('//') || caminho.startsWith('/\\')) return null
  if (caminho === '/' || caminho.startsWith('/oauth/') || caminho.startsWith('/entrar')) return null
  return caminho
}

/** Prepara o login (guarda state e verifier nesta aba) e devolve a URL da tela de login. */
export async function urlDeLogin(voltarPara: string, cfg: Config = configPadrao): Promise<string> {
  const verifier = aleatorio(32)
  const state = aleatorio(16)
  const pendente: LoginPendente = { state, verifier, voltarPara }
  sessionStorage.setItem(CHAVE_LOGIN, JSON.stringify(pendente))
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    code_challenge: await gerarChallenge(verifier),
    code_challenge_method: 'S256',
    state,
  })
  return `${cfg.authUrl}/v1/oauth/autorizar?${params.toString()}`
}

function lerLoginPendente(): LoginPendente | null {
  const bruto = sessionStorage.getItem(CHAVE_LOGIN)
  if (!bruto) return null
  try {
    const dados = JSON.parse(bruto) as Partial<LoginPendente>
    if (typeof dados.state === 'string' && typeof dados.verifier === 'string') {
      return { state: dados.state, verifier: dados.verifier, voltarPara: dados.voltarPara ?? '/' }
    }
  } catch {
    // ignora: trata como se não houvesse login pendente
  }
  return null
}

function mensagemDe(dados: unknown): string | null {
  if (dados && typeof dados === 'object') {
    const { mensagem, error_description: descricao } = dados as Record<string, unknown>
    if (typeof mensagem === 'string' && mensagem) return mensagem
    if (typeof descricao === 'string' && descricao) return descricao
  }
  return null
}

async function pedirToken(corpo: URLSearchParams, cfg: Config): Promise<Sessao> {
  let resposta: Response
  try {
    resposta = await fetch(`${cfg.authUrl}/v1/oauth/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: corpo,
    })
  } catch {
    throw new ErroLogin('Não foi possível falar com a Identidade. Tente de novo em instantes.')
  }
  const dados: unknown = await resposta.json().catch(() => null)
  if (!resposta.ok) {
    throw new ErroLogin(mensagemDe(dados) ?? `A Identidade recusou o login (HTTP ${resposta.status}).`)
  }
  const { access_token: token, refresh_token: refreshToken } = (dados ?? {}) as Record<string, unknown>
  const usuario = typeof token === 'string' ? usuarioDoToken(token) : null
  if (typeof token !== 'string' || !usuario) {
    throw new ErroLogin('A Identidade devolveu um token que este front não reconhece.')
  }
  return { token, refreshToken: typeof refreshToken === 'string' ? refreshToken : undefined, usuario }
}

/** Passo 3: confere o state e troca o code pelo token. `busca` é o location.search do callback. */
export async function concluirLogin(
  busca: string,
  cfg: Config = configPadrao,
): Promise<{ sessao: Sessao; voltarPara: string }> {
  const params = new URLSearchParams(busca)
  const pendente = lerLoginPendente()
  sessionStorage.removeItem(CHAVE_LOGIN)

  const erro = params.get('error')
  if (erro) {
    throw new ErroLogin(params.get('error_description') || `A Identidade não concluiu o login (${erro}).`)
  }
  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state) throw new ErroLogin('O retorno do login veio incompleto. Entre de novo.')
  if (!pendente || pendente.state !== state) {
    throw new ErroLogin('Este retorno de login não corresponde a um login iniciado nesta aba. Entre de novo.')
  }

  const sessao = await pedirToken(
    new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: pendente.verifier,
      client_id: cfg.clientId,
      redirect_uri: redirectUri(),
    }),
    cfg,
  )
  return { sessao, voltarPara: pendente.voltarPara }
}

/** Pede um novo access token com o refresh token, quando a Identidade entregou um. */
export function renovarSessao(refreshToken: string, cfg: Config = configPadrao): Promise<Sessao> {
  return pedirToken(
    new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: cfg.clientId }),
    cfg,
  )
}

const PARAMETROS_DE_TOKEN = ['access_token', 'token', 'token_type', 'expires_in']

/**
 * Quem vem do sistema principal já logado chega com o token na URL (o sessionStorage não é
 * compartilhado entre sites). Aceita #access_token=..., ?access_token=... ou ?token=... e
 * devolve a URL sem o token, para ele não ficar no histórico nem ser copiado num link.
 */
export function tokenDaUrl(url: URL): { token: string; urlLimpa: string } | null {
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const busca = new URLSearchParams(url.search)
  const tokenNoHash = hash.get('access_token')
  const token = tokenNoHash ?? busca.get('access_token') ?? busca.get('token')
  if (!token) return null

  for (const nome of PARAMETROS_DE_TOKEN) {
    hash.delete(nome)
    busca.delete(nome)
  }
  const novaBusca = busca.toString()
  // Só remonta o fragmento se o token estava nele; um #ancora comum fica como veio.
  const restoDoHash = hash.toString()
  const novoHash = tokenNoHash ? (restoDoHash ? `#${restoDoHash}` : '') : url.hash
  return { token, urlLimpa: `${url.pathname}${novaBusca ? `?${novaBusca}` : ''}${novoHash}` }
}

/** Sessão vinda do sistema principal, se a URL trouxer um token válido para a delivery-api. */
export function sessaoDaUrl(): Sessao | null {
  const achado = tokenDaUrl(new URL(window.location.href))
  if (!achado) return null
  window.history.replaceState(window.history.state, '', achado.urlLimpa)
  const usuario = usuarioDoToken(achado.token)
  return usuario ? { token: achado.token, usuario } : null
}

export function salvarSessao(sessao: Sessao | null): void {
  if (sessao) sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao))
  else sessionStorage.removeItem(CHAVE_SESSAO)
}

/** Sessão desta aba, se ainda valer. O usuário vem de novo do token, não do que foi salvo. */
export function lerSessaoSalva(): Sessao | null {
  const bruto = sessionStorage.getItem(CHAVE_SESSAO)
  if (!bruto) return null
  try {
    const { token, refreshToken } = JSON.parse(bruto) as Partial<Sessao>
    const usuario = typeof token === 'string' ? usuarioDoToken(token) : null
    if (typeof token === 'string' && usuario) {
      return { token, refreshToken: typeof refreshToken === 'string' ? refreshToken : undefined, usuario }
    }
  } catch {
    // sessão corrompida: descarta
  }
  sessionStorage.removeItem(CHAVE_SESSAO)
  return null
}

/** Ponto único para sair do front (permite trocar nos testes). */
export const navegador = {
  ir(url: string): void {
    window.location.assign(url)
  },
}
