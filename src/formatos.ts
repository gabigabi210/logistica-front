export function reais(centavos: number | null | undefined): string {
  if (centavos == null) return '—'
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function distancia(metros: number | null | undefined): string {
  if (metros == null) return '—'
  if (metros < 1000) return `${Math.round(metros)} m`
  return `${(metros / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`
}

export function hora(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const data = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(data.getTime())) return '—'
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function linkDoMapa(latitude: number, longitude: number): string {
  const lat = latitude.toFixed(5)
  const lon = longitude.toFixed(5)
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`
}

/** "Olá, Rafa" pelo primeiro nome; se o nome no Perfis for um e-mail, não o repete na tela. */
export function saudacao(nome: string | null | undefined): string {
  const primeiro = nome?.trim().split(/\s+/)[0]
  return primeiro && !primeiro.includes('@') ? `Olá, ${primeiro}` : 'Olá!'
}
