import { config } from '../config'
import { requisitar } from './http'

export type Localizacao = {
  id: string
  despachoId: string
  latitude: number
  longitude: number
  registradoEm: string
}

/** Tracking: guarda as posições do entregador; a hora é a do servidor. */
export const tracking = {
  enviarLocalizacao: (despachoId: string, latitude: number, longitude: number) =>
    requisitar<Localizacao>(`${config.trackingUrl}/api/v1/entregas/${encodeURIComponent(despachoId)}/localizacoes`, {
      metodo: 'POST',
      corpo: { latitude, longitude },
    }),
}
