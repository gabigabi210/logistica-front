/** Linha do tempo da entrega: etapas concluídas, a atual e as que faltam. */
export function Etapas({ etapas, atual, rotulo }: { etapas: string[]; atual: number; rotulo: string }) {
  return (
    <ol className="etapas" aria-label={rotulo}>
      {etapas.map((etapa, i) => {
        const estado = i < atual ? 'feita' : i === atual ? 'atual' : 'futura'
        return (
          <li key={etapa} className={`etapa etapa--${estado}`} aria-current={i === atual ? 'step' : undefined}>
            <span className="etapa__marca" aria-hidden>
              {i < atual ? '✓' : i + 1}
            </span>
            <span>{etapa}</span>
          </li>
        )
      })}
    </ol>
  )
}
