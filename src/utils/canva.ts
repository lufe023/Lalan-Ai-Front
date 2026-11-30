/**
 * Canva en «Pásale a Lalan tu catálogo». La dueña conecta su cuenta de Canva
 * una vez (la ventana oficial de Canva) y desde ahí pega el enlace de su
 * diseño: Lalan baja cada página como foto y la lee como un PDF.
 *
 * En la computadora la ventana de Canva se abre aparte; en el teléfono (y en
 * la app instalada) se va en la misma pestaña y vuelve por /canva-conectado
 * → /app/?canva_code=… (lo termina RetornoInstagram) con el enlace guardado
 * aquí, para que Lalan siga leyéndolo sola.
 */
import { api } from '../services/api';

export interface EstadoCanva { disponible: boolean; conectada: boolean; cuenta: string | null }

interface RespuestaVentana { tipo: 'lalan-canva'; code: string; state: string; error: string }

const ESPERA_CERRADA_MS = 500;
const PENDIENTE = 'lalan-canva-pendiente';

/** ¿Es un enlace de Canva? (de editar, de ver o corto) */
export function esEnlaceDeCanva(enlace: string): boolean {
  try {
    const u = new URL(enlace.trim());
    const host = u.hostname.toLowerCase();
    return host === 'canva.com' || host.endsWith('.canva.com') || host === 'canva.link';
  } catch { return false; }
}

export const estadoCanva = () => api.get<EstadoCanva>('/canva');
export const desconectarCanva = () => api.delete<{ conectada: boolean }>('/canva');
export const paginasDeCanva = (enlace: string) =>
  api.post<{ titulo: string; total: number; paginas: string[] }>('/canva/paginas', { enlace });
export const terminarConexionCanva = (code: string, state: string) =>
  api.post<{ conectada: boolean; cuenta: string | null }>('/canva/conectar', { code, state });

/** El enlace que se estaba leyendo cuando se fue a Canva en la misma pestaña */
export function guardarEnlacePendiente(enlace: string) {
  try { sessionStorage.setItem(PENDIENTE, enlace); } catch { /* sin almacenamiento: tendrá que pegarlo otra vez */ }
}
export function tomarEnlacePendiente(): string | null {
  try {
    const e = sessionStorage.getItem(PENDIENTE);
    sessionStorage.removeItem(PENDIENTE);
    return e;
  } catch { return null; }
}
export function hayEnlacePendiente(): boolean {
  try { return !!sessionStorage.getItem(PENDIENTE); } catch { return false; }
}

const enComputadora = () => window.matchMedia?.('(pointer: fine)').matches && !window.matchMedia?.('(display-mode: standalone)').matches;

function esperarVentana(ventana: Window): Promise<RespuestaVentana> {
  return new Promise((resolve, reject) => {
    const alRecibir = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.tipo !== 'lalan-canva') return;
      limpiar(); resolve(e.data as RespuestaVentana);
    };
    const reloj = window.setInterval(() => {
      if (ventana.closed) { limpiar(); reject(new Error('Cerraste la ventana de Canva antes de terminar.')); }
    }, ESPERA_CERRADA_MS);
    const limpiar = () => { window.removeEventListener('message', alRecibir); window.clearInterval(reloj); };
    window.addEventListener('message', alRecibir);
  });
}

/**
 * Abre la ventana de Canva y termina la conexión. Devuelve el estado nuevo,
 * o null si se fue en la misma pestaña (al volver lo termina la app y sigue
 * con `enlace`).
 */
export async function conectarCanva(enlace?: string): Promise<EstadoCanva | null> {
  // La ventana se abre YA (con el toque); si se abriera después de pedir la URL, el navegador la bloquea
  const ventana = enComputadora() ? window.open('', 'lalan-canva', 'width=560,height=760') : null;
  try {
    const { url } = await api.get<{ url: string }>('/canva/url');
    if (!ventana) {
      if (enlace) guardarEnlacePendiente(enlace);
      window.location.assign(url);
      return null;
    }
    ventana.location.href = url;
    const r = await esperarVentana(ventana);
    if (!r.code) throw new Error(r.error && r.error !== 'access_denied' ? `Canva: ${r.error}` : 'No se completó la conexión con Canva.');
    const c = await terminarConexionCanva(r.code, r.state);
    return { disponible: true, conectada: true, cuenta: c.cuenta };
  } catch (e) {
    ventana?.close();
    throw e;
  }
}
