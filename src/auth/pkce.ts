/**
 * PKCE (RFC 7636) para o login OAuth na Identidade: o front gera um segredo de uso único
 * (code_verifier), manda só o hash dele (code_challenge) ao pedir o login e apresenta o
 * segredo ao trocar o código pelo token. Assim um código interceptado não serve sozinho.
 */

export function base64url(bytes: Uint8Array): string {
  let binario = ''
  for (const byte of bytes) binario += String.fromCharCode(byte)
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Texto aleatório em base64url; 32 bytes geram 43 caracteres. */
export function aleatorio(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function gerarChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(hash))
}
