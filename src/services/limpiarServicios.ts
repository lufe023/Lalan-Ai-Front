import { api } from './api';

/** Un servicio en «Quitar los que no haces», con cuánto se ha usado */
export interface ServicioParaLimpiar {
  id: string;
  name: string;
  category: string;
  categoryName: string | null;
  locationId: string | null;
  plantilla: string | null;
  fotoId: string | null;
  color: string | null;
  durationMinutes: number;
  createdAt: string;
  citas: number;
  ventas: number;
  /** Sin una cita ni una venta: casi seguro lo marcó al configurar y no lo hace */
  sinUso: boolean;
}

/** Archivar o devolver varios servicios de una vez. Nunca se borra nada. */
export const serviciosApi = {
  paraLimpiar: () => api.get<ServicioParaLimpiar[]>('/services/para-limpiar'),
  /** `ids` de la respuesta trae también las copias de precio archivadas: «Deshacer» devuelve esas */
  archivarVarios: (ids: string[]) => api.post<{ archivados: number; ids: string[] }>('/services/archivar-varios', { ids }),
  restaurarVarios: (ids: string[]) => api.post<{ restaurados: number }>('/services/restaurar-varios', { ids }),
};
