/**
 * Linha do tempo da entrega: etapas concluídas, a atual e as que faltam.
 * Com `concluido`, todas aparecem feitas (verde com ✓), inclusive a última: a entrega acabou.
 */
export function Etapas({
  etapas,
  atual,
  rotulo,
  concluido = false,
}: {
  etapas: string[]
  atual: number
  rotulo: string
  concluido?: boolean
}) {
  return (
    <ol className="etapas" aria-label={rotulo}>
      {etapas.map((etapa, i) => {
        const feita = concluido || i < atual
        const estado = feita ? 'feita' : i === atual ? 'atual' : 'futura'
        return (
          <li key={etapa} className={`etapa etapa--${estado}`} aria-current={estado === 'atual' ? 'step' : undefined}>
            <span className="etapa__marca" aria-hidden>
              {feita ? '✓' : i + 1}
            </span>
            <span>{etapa}</span>
          </li>
        )
      })}
    </ol>
  )
}
