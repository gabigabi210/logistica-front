import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Entregador } from '../api/frota'
import { logarComo, renderizarApp, simularFetch, type Requisicao, type Resposta } from '../test/utilitarios'

const ana: Entregador = { id: 'a1', nome: 'Ana Souza', telefone: '81911110000', veiculo: 'moto', placa: 'AAA1A11', status: 'disponivel', criadoEm: '' }
const bia: Entregador = { id: 'b2', nome: 'Bia Melo', telefone: '81922220000', veiculo: 'bicicleta', placa: null, status: 'inativo', criadoEm: '' }
const caio: Entregador = { id: 'c3', nome: 'Caio Reis', telefone: '81933330000', veiculo: 'carro', placa: 'CCC3C33', status: 'ocupado', criadoEm: '' }

const UUID_PERFIS = '3fa85f64-5717-4562-b3fc-2c963f66afa6'

function backend(outras?: (req: Requisicao) => Resposta | undefined) {
  let lista = [ana, bia, caio]
  return simularFetch((req) => {
    const extra = outras?.(req)
    if (extra) return extra
    const url = new URL(req.url, 'http://x')
    if (req.metodo === 'GET' && url.pathname === '/api/frota/api/v1/entregadores') {
      const status = url.searchParams.get('status')
      return { corpo: status ? lista.filter((e) => e.status === status) : lista }
    }
    if (req.metodo === 'PATCH') {
      const id = url.pathname.split('/').at(-2)
      lista = lista.map((e) => (e.id === id ? { ...e, status: (req.corpo as { status: Entregador['status'] }).status } : e))
      return { corpo: lista.find((e) => e.id === id) }
    }
    if (req.metodo === 'DELETE') {
      const id = url.pathname.split('/').at(-1)
      lista = lista.map((e) => (e.id === id ? { ...e, status: 'inativo' as const } : e))
      return { status: 204 }
    }
    if (req.metodo === 'POST') {
      const novo = { ...(req.corpo as Entregador), id: (req.corpo as { id?: string }).id ?? 'novo', status: 'disponivel' as const, criadoEm: '' }
      lista = [...lista, novo]
      return { status: 201, corpo: novo }
    }
    if (req.metodo === 'GET') {
      const importado = { ...bia, id: url.pathname.split('/').at(-1)!, nome: 'Duda Paz' }
      lista = [...lista, importado]
      return { corpo: importado }
    }
    return { status: 500 }
  })
}

const itemDe = (nome: string) => screen.getByText(nome).closest('li') as HTMLElement

beforeEach(() => {
  logarComo('ADMIN')
})

describe('painel do admin da frota', () => {
  it('lista os entregadores com o status de cada um e o token do admin', async () => {
    const chamadas = backend()
    renderizarApp('/admin')
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument()
    expect(within(itemDe('Ana Souza')).getByText('Disponível')).toBeInTheDocument()
    expect(within(itemDe('Bia Melo')).getByText('Inativo')).toBeInTheDocument()
    expect(within(itemDe('Caio Reis')).getByText('Em entrega')).toBeInTheDocument()
    expect(within(itemDe('Caio Reis')).queryByRole('button')).not.toBeInTheDocument()
    expect(chamadas[0].headers.Authorization).toMatch(/^Bearer /)
  })

  it('filtra por status nas abas', async () => {
    const chamadas = backend()
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.click(screen.getByRole('tab', { name: 'Inativos' }))
    await waitFor(() => expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument())
    expect(screen.getByText('Bia Melo')).toBeInTheDocument()
    expect(chamadas.at(-1)!.url).toBe('/api/frota/api/v1/entregadores?status=inativo')
    expect(screen.getByRole('tab', { name: 'Inativos' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('tab', { name: 'Inativos' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Em entrega' }))
    expect(await screen.findByText('Caio Reis')).toBeInTheDocument()
  })

  it('aba sem ninguém', async () => {
    backend((req) => (req.url.includes('status=') ? { corpo: [] } : undefined))
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.click(screen.getByRole('tab', { name: 'Disponíveis' }))
    expect(await screen.findByText('Nenhum entregador aqui.')).toBeInTheDocument()
  })

  it('ativa e desativa', async () => {
    const chamadas = backend()
    renderizarApp('/admin')
    await screen.findByText('Bia Melo')
    await userEvent.click(within(itemDe('Bia Melo')).getByRole('button', { name: 'Ativar' }))
    expect(await screen.findByText('Bia Melo está disponível.')).toBeInTheDocument()
    await userEvent.click(within(itemDe('Ana Souza')).getByRole('button', { name: 'Desativar' }))
    expect(await screen.findByText('Ana Souza foi desativado.')).toBeInTheDocument()
    expect(chamadas.filter((c) => c.metodo !== 'GET').map((c) => `${c.metodo} ${c.url}`)).toEqual([
      'PATCH /api/frota/api/v1/entregadores/b2/status',
      'DELETE /api/frota/api/v1/entregadores/a1',
    ])
    await waitFor(() => expect(within(itemDe('Ana Souza')).getByText('Inativo')).toBeInTheDocument())
  })

  it('não desativa quem está em entrega (a Frota recusa e o painel mostra)', async () => {
    backend((req) => (req.metodo === 'DELETE' ? { status: 409, corpo: { erro: true, mensagem: 'Entregador em entrega' } } : undefined))
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.click(within(itemDe('Ana Souza')).getByRole('button', { name: 'Desativar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Entregador em entrega')
  })

  it('cadastra um entregador com o id do Perfis', async () => {
    const chamadas = backend()
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.type(screen.getByLabelText('Nome'), 'Eva Lins')
    await userEvent.type(screen.getByLabelText('Telefone'), '81944440000')
    await userEvent.selectOptions(screen.getByLabelText('Veículo'), 'carro')
    await userEvent.type(screen.getByLabelText(/Placa/), 'eee4e44')
    await userEvent.type(screen.getByLabelText(/Id no Perfis/), UUID_PERFIS)
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    expect(await screen.findByText('Eva Lins foi cadastrado (disponível).')).toBeInTheDocument()
    expect(chamadas.find((c) => c.metodo === 'POST')!.corpo).toEqual({
      id: UUID_PERFIS,
      nome: 'Eva Lins',
      telefone: '81944440000',
      veiculo: 'carro',
      placa: 'EEE4E44',
    })
    expect(screen.getByLabelText('Nome')).toHaveValue('')
  })

  it('cadastro sem id nem placa; erro do serviço mantém o formulário', async () => {
    const chamadas = backend((req) =>
      req.metodo === 'POST' ? { status: 409, corpo: { erro: true, mensagem: 'Telefone ja cadastrado' } } : undefined,
    )
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.type(screen.getByLabelText('Nome'), 'Fabi')
    await userEvent.type(screen.getByLabelText('Telefone'), '81911110000')
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Telefone ja cadastrado')
    expect(chamadas.find((c) => c.metodo === 'POST')!.corpo).toEqual({ nome: 'Fabi', telefone: '81911110000', veiculo: 'moto' })
    expect(screen.getByLabelText('Nome')).toHaveValue('Fabi')
  })

  it('recusa id do Perfis que não é UUID', async () => {
    const chamadas = backend()
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.type(screen.getByLabelText('Nome'), 'Gil')
    await userEvent.type(screen.getByLabelText('Telefone'), '1')
    await userEvent.type(screen.getByLabelText(/Id no Perfis/), '123')
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('deve ser um UUID')
    expect(chamadas.some((c) => c.metodo === 'POST')).toBe(false)
  })

  it('traz um entregador do Perfis pelo id da conta', async () => {
    const chamadas = backend()
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.type(screen.getByLabelText('Id da conta'), UUID_PERFIS)
    await userEvent.click(screen.getByRole('button', { name: 'Trazer para a frota' }))
    expect(await screen.findByText('Duda Paz está na frota (inativo).')).toBeInTheDocument()
    expect(chamadas.some((c) => c.url === `/api/frota/api/v1/entregadores/${UUID_PERFIS}`)).toBe(true)
    expect(await screen.findByText('Duda Paz')).toBeInTheDocument()
  })

  it('importação com id inválido não chama a Frota', async () => {
    backend()
    renderizarApp('/admin')
    await screen.findByText('Ana Souza')
    await userEvent.type(screen.getByLabelText('Id da conta'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Trazer para a frota' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe o id (UUID)')
  })

  it('Frota fora do ar', async () => {
    simularFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    renderizarApp('/admin')
    expect(await screen.findByRole('alert')).toHaveTextContent(/acordando/)
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
