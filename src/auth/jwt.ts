/** Papéis do RBAC da Identidade. */
export type Papel = 'CLIENTE' | 'LOJA' | 'ENTREGADOR' | 'ADMIN'

const PAPEIS: readonly Papel[] = ['CLIENTE', 'LOJA', 'ENTREGADOR', 'ADMIN']

/** O que o front usa do token: o user_id (claim sub), o papel e quando expira. */
export type Usuario = {
  id: string
  papel: Papel
  /** Epoch em milissegundos. */
  expiraEm: number
}

export const AUDIENCIA = 'delivery-api'

function base64urlParaTexto(parte: string): string {
  const base64 = parte.replace(/-/g, '+').replace(/_/g, '/')
  const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binario = atob(completo)
  const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/** Lê as claims do JWT. Não confere a assinatura: quem confere o token é o backend (RBAC). */
export function lerClaims(token: string): Record<string, unknown> | null {
  const partes = token.split('.')
  if (partes.length !== 3) return null
  try {
    const claims: unknown = JSON.parse(base64urlParaTexto(partes[1]))
    return claims && typeof claims === 'object' && !Array.isArray(claims) ? (claims as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Extrai o usuário do access token da Identidade. Devolve null se o token não tem o formato
 * esperado, se é para outro serviço (aud) ou se já expirou.
 */
export function usuarioDoToken(token: string, agora = Date.now()): Usuario | null {
  const claims = lerClaims(token)
  if (!claims) return null
  const { sub, role, exp, aud } = claims
  if (typeof sub !== 'string' || !sub) return null
  if (typeof role !== 'string' || !PAPEIS.includes(role as Papel)) return null
  if (typeof exp !== 'number') return null
  if (aud !== undefined) {
    const audiencias = Array.isArray(aud) ? aud : [aud]
    if (!audiencias.includes(AUDIENCIA)) return null
  }
  const expiraEm = exp * 1000
  if (expiraEm <= agora) return null
  return { id: sub, papel: role as Papel, expiraEm }
}

export function paginaInicialDo(papel: Papel): string {
  switch (papel) {
    case 'ENTREGADOR':
      return '/entregador'
    case 'ADMIN':
      return '/admin'
    default:
      return '/acompanhar'
  }
}

export const NOME_DO_PAPEL: Record<Papel, string> = {
  CLIENTE: 'Cliente',
  LOJA: 'Loja',
  ENTREGADOR: 'Entregador',
  ADMIN: 'Admin',
}
