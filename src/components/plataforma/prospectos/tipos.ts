/** Prospectos (Plataforma → Prospectos): el CRM para vender Lalan */

export const ETAPAS = [
  'por_contactar', 'contactado', 'respondio', 'demo_agendada', 'demo_hecha', 'en_prueba', 'cliente', 'no_por_ahora', 'no_interesa',
] as const;
export type Etapa = (typeof ETAPAS)[number];

export const NOMBRE_ETAPA: Record<Etapa, string> = {
  por_contactar: 'Por contactar', contactado: 'Contactado', respondio: 'Respondió', demo_agendada: 'Demo agendada',
  demo_hecha: 'Demo hecha', en_prueba: 'En prueba', cliente: 'Cliente', no_por_ahora: 'No por ahora', no_interesa: 'No interesa',
};

/** Color de cada etapa (chip) */
export const COLOR_ETAPA: Record<Etapa, string> = {
  por_contactar: 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300',
  contactado: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  respondio: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
  demo_agendada: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  demo_hecha: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200',
  en_prueba: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200',
  cliente: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  no_por_ahora: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
  no_interesa: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200',
};

export interface Enlaces { whatsapp: string | null; instagram: string | null; perfilInstagram: string | null }

export interface ResumenProspecto {
  id: string; salon: string; contacto: string | null; tipo: string | null; ciudad: string | null; sector: string | null; prioridad: string | null;
  telefono: string | null; instagram: string | null; operador: string | null; etapa: Etapa;
  proximoPaso: string | null; proximoSeguimiento: string | null; vendedora: boolean; ventanaAbierta: boolean;
  ultimoDeEllaEn: string | null; ultimoContactoEn: string | null; archivado: boolean; mensajeInicial: string | null; tenantId: string | null;
  enlaces: Enlaces;
}

export interface FilaProspecto extends ResumenProspecto {
  ultimo: { de: 'entrada' | 'salida' | 'equipo'; texto: string; en: string } | null;
  borradores: number;
}

export interface ListaProspectos {
  total: number;
  porEtapa: Record<Etapa, number>;
  operadores: string[];
  prospectos: FilaProspecto[];
}

export type TipoEvento = 'entrada' | 'salida' | 'equipo' | 'borrador' | 'nota' | 'etapa';

export interface EventoProspecto {
  id: string; tipo: TipoEvento; texto: string; estado: string | null; fueraDeVentana: boolean; enVoz: boolean; en: string; quien: string | null;
}

export interface Ficha extends ResumenProspecto {
  seguidores: number | null; agenda: string | null; fuente: string | null; enlace: string | null; notas: string | null;
  salonCliente: { id: string; name: string } | null;
  eventos: EventoProspecto[];
}

export interface AjusteVentas { modelo: string; guia: string; escribeSola: boolean; firma: string; horarios: string; notasDeVoz: boolean; vozAzure: string }

export interface DatosAjuste {
  ajuste: AjusteVentas;
  guiaEnUso: string;
  guiaDeLalan: boolean;
  modeloPorDefecto: string;
  hayIa: boolean;
  lineaLista: boolean;
  /** La voz de Azure tiene su clave en el servidor */
  hayAzure: boolean;
  voces: string[];
}

/** WhatsApp con el texto ya escrito (Luis lo manda desde su teléfono) */
export const waMe = (telefono: string, texto?: string | null) =>
  `https://wa.me/${telefono.replace(/\D/g, '')}${texto?.trim() ? `?text=${encodeURIComponent(texto.trim())}` : ''}`;

/** 18092299444 → 809-229-9444 */
export function telefonoBonito(t: string | null): string {
  const d = (t ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) return `${d.slice(1, 4)}-${d.slice(4, 7)}-${d.slice(7)}`;
  return d ? `+${d}` : '';
}

/** «hoy», «mañana», «hace 3 días», «el 20 dic» */
export function cuandoEs(iso: string | null): { texto: string; vencido: boolean } | null {
  if (!iso) return null;
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' });
  const hoy = new Date();
  const diff = Math.round((new Date(dia(d)).getTime() - new Date(dia(hoy)).getTime()) / 86_400_000);
  if (diff === 0) return { texto: 'hoy', vencido: false };
  if (diff === 1) return { texto: 'mañana', vencido: false };
  if (diff === -1) return { texto: 'ayer', vencido: true };
  if (diff < 0) return { texto: `hace ${-diff} días`, vencido: true };
  return { texto: d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'America/Santo_Domingo' }), vencido: false };
}

/** Hora corta de un mensaje */
export const hora = (iso: string) => new Date(iso).toLocaleString('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Santo_Domingo' });

/** AAAA-MM-DD en RD (para el campo de fecha) */
export const diaRd = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' }) : '');
