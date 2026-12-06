import { describe, expect, it } from 'vitest'
import { criarToken } from '../test/utilitarios'
import { lerClaims, NOME_DO_PAPEL, paginaInicialDo, usuarioDoToken } from './jwt'

describe('usuarioDoToken', () => {
  it('tira o user_id da claim sub e o papel da claim role', () => {
    const exp = Math.floor(Date.now() / 1000) + 600
    expect(usuarioDoToken(criarToken({ sub: 'abc', role: 'ENTREGADOR', exp }))).toEqual({
      id: 'abc',
      papel: 'ENTREGADOR',
      expiraEm: exp * 1000,
    })
  })

  it('aceita aud em lista e token sem aud', () => {
    expect(usuarioDoToken(criarToken({ aud: ['outra', 'delivery-api'] }))).not.toBeNull()
    expect(usuarioDoToken(criarToken({ aud: undefined }))).not.toBeNull()
  })

  it('recusa token expirado, de outro serviço ou sem as claims', () => {
    const passado = Math.floor(Date.now() / 1000) - 1
    expect(usuarioDoToken(criarToken({ exp: passado }))).toBeNull()
    expect(usuarioDoToken(criarToken({ aud: 'outra-api' }))).toBeNull()
    expect(usuarioDoToken(criarToken({ role: 'GERENTE' }))).toBeNull()
    expect(usuarioDoToken(criarToken({ sub: '' }))).toBeNull()
    expect(usuarioDoToken(criarToken({ exp: 'amanhã' }))).toBeNull()
  })

  it('recusa o que não é JWT', () => {
    expect(usuarioDoToken('abc')).toBeNull()
    expect(usuarioDoToken('a.%%%.c')).toBeNull()
    expect(lerClaims(`a.${btoa('[1,2]')}.c`)).toBeNull()
  })

  it('lê claims com acentos (UTF-8)', () => {
    expect(lerClaims(criarToken({ nome: 'João' }))?.nome).toBe('João')
  })
})

describe('paginaInicialDo', () => {
  it('leva cada papel para a sua área', () => {
    expect(paginaInicialDo('ENTREGADOR')).toBe('/entregador')
    expect(paginaInicialDo('ADMIN')).toBe('/admin')
    expect(paginaInicialDo('CLIENTE')).toBe('/acompanhar')
    expect(paginaInicialDo('LOJA')).toBe('/acompanhar')
    expect(NOME_DO_PAPEL.LOJA).toBe('Loja')
  })
})
