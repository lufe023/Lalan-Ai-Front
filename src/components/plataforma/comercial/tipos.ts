/** Equipos, embajadores y contratos (Plataforma → Comercial). Montos en centavos, porcentajes en puntos básicos */

export type TipoEmbajador = 'vendedor' | 'influencer' | 'clienta' | 'otro';
export const TIPOS_EMBAJADOR: { id: TipoEmbajador; nombre: string }[] = [
  { id: 'vendedor', nombre: 'Vendedor' },
  { id: 'influencer', nombre: 'Influencer' },
  { id: 'clienta', nombre: 'Clienta' },
  { id: 'otro', nombre: 'Otro' },
];
export const nombreTipo = (t: string) => TIPOS_EMBAJADOR.find((x) => x.id === t)?.nombre ?? t;

/** Meses que dura el contrato. null = sin fecha de fin */
export type Duracion = number | null;

/** Lo que paga el socio por entrar y por renovar (montos libres, en centavos) */
export interface Inscripcion {
  fundador: boolean;
  montoCent: number;
  incluye: string;
  renovacionCent: number;
  renovacionGratisConSalones: number | null;
}
export interface NivelInscripcion { clave: string; nombre: string; montoCent: number; incluye: string }

export interface TerminosEmbajador {
  duracionMeses?: Duracion;
  comision: { tipo: 'porcentaje' | 'fijo'; bp: number; montoCent: number; meses: number | null };
}
export interface TerminosEquipo {
  duracionMeses?: Duracion;
  inscripcion?: Inscripcion;
  parteLalanBp: number;
  soporte: { cobra: boolean; bp: number };
  costos: 'iguales';
  diferencia: { planGratis: 'lalan' | 'equipo'; promociones: 'lalan' | 'equipo' };
  topeEmbajadorBp: number;
}

export interface Contrato {
  id: string; equipoId: string | null; embajadorId: string | null; version: number;
  estado: 'borrador' | 'firmado' | 'descartado';
  vigenteDesde: string; vigenteHasta: string | null; moneda: string;
  terminos: TerminosEmbajador | TerminosEquipo; notas: string | null;
  creadoEn: string; firmadoEn: string | null;
  /** Cuándo vence (de la duración) y cuántos días le quedan; null = no vence */
  vence?: string | null; diasParaVencer?: number | null;
  inscripcionPagadaEn?: string | null; inscripcionMedio?: string | null; inscripcionReferencia?: string | null;
  /** El contrato firmado en papel, subido (PDF o foto) */
  archivos?: ArchivoContrato[];
  /** Hay texto editado a mano (si no, el PDF sale del modelo) */
  texto?: unknown;
}

export interface ArchivoContrato { id: string; contratoId: string; nombre: string; tipo: string; tamano: number; subidoEn: string; archivadoEn: string | null }

export interface Clausula { titulo: string; parrafos: string[] }
export interface TextoContrato { clausulas: Clausula[]; modelo: Clausula[]; editado: boolean; desactualizado: boolean; sePuedeEditar: boolean }

/** "vence en 12 días", "venció hace 3 días", "vence hoy" */
export function venceTexto(dias: number | null | undefined): string | null {
  if (dias === null || dias === undefined) return null;
  if (dias > 1) return `vence en ${dias} días`;
  if (dias === 1) return 'vence mañana';
  if (dias === 0) return 'vence hoy';
  return `venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}`;
}

export interface EquipoComercial {
  id: string; nombre: string; responsableId: string | null; esLalan: boolean; archivado: boolean;
  responsable: { id: string; name: string; email: string } | null;
  embajadores: number; salones: number; contrato: Contrato | null; borrador: boolean;
}

export interface Embajador {
  id: string; equipoId: string; nombre: string; tipo: TipoEmbajador; telefono: string | null; correo: string | null;
  codigo: string; notas: string | null; archivado: boolean; creadoEn: string;
  tieneDatosPago: boolean; salones: number; contrato: Contrato | null; borrador: boolean;
}

export interface Tramo {
  id: string; tenantId: string; equipoId: string; embajadorId: string | null;
  desde: string; hasta: string | null; origen: 'alta' | 'enlace' | 'registro' | 'cambio';
  motivo: string | null; porNombre: string | null;
  equipo: { id: string; nombre: string; esLalan: boolean } | null;
  embajador: { id: string; nombre: string; codigo: string; tipo: string; archivado: boolean } | null;
}

export interface FichaEmbajador extends Omit<Embajador, 'tieneDatosPago' | 'salones' | 'contrato' | 'borrador'> {
  datosPago: string | null;
  equipo: { id: string; nombre: string; esLalan: boolean } | null;
  salones: (Tramo & { salon: { id: string; name: string; active: boolean } | null })[];
  contratos: Contrato[];
  /** Su entrada a Lalan (su portal «Lo mío»). null = no entra */
  entrada: { email: string; activa: boolean } | null;
}

export interface ComercialSalon { actual: Tramo | null; historial: Tramo[]; recomendoTexto: string | null }

export interface ParaElegir {
  embajadores: { id: string; nombre: string; codigo: string; tipo: string; equipoId: string; equipo: string }[];
  equipos: { id: string; nombre: string; esLalan: boolean }[];
}

export const ORIGEN: Record<Tramo['origen'], string> = {
  alta: 'al crearlo', enlace: 'por su enlace', registro: 'se registró sola', cambio: 'cambio',
};

/** 1250 → "12,5 %" */
export const pct = (bp: number) => `${(bp / 100).toLocaleString('es-DO', { maximumFractionDigits: 2 })} %`;
/** 150050, "USD" → "US$1,500.50" */
export const dinero = (cent: number, moneda: string) => {
  try { return (cent / 100).toLocaleString('es-DO', { style: 'currency', currency: moneda, minimumFractionDigits: 2 }); }
  catch { return `${moneda} ${(cent / 100).toFixed(2)}`; }
};
export const dia = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric' });

export function esTerminosEquipo(t: Contrato['terminos']): t is TerminosEquipo {
  return (t as TerminosEquipo).parteLalanBp !== undefined;
}

/** En una línea, lo que dice el contrato */
export function resumenContrato(c: Contrato): string {
  const t = c.terminos;
  if (esTerminosEquipo(t)) {
    return `Lalan ${pct(t.parteLalanBp)}, el equipo ${pct(10_000 - t.parteLalanBp)} de lo que queda tras el mantenimiento`;
  }
  const k = t.comision;
  const cuanto = k.tipo === 'fijo' ? `${dinero(k.montoCent, c.moneda)} al mes por salón` : `${pct(k.bp)} de lo que paga cada salón`;
  return `${cuanto}, ${k.meses ? `${k.meses} ${k.meses === 1 ? 'mes' : 'meses'}` : 'mientras pague'}`;
}

/** El enlace que comparte el embajador: la página de Lalan con su código */
export const enlaceDe = (codigo: string) => `${window.location.origin}/?ref=${encodeURIComponent(codigo)}`;

export const MONEDAS = ['USD', 'DOP', 'EUR', 'MXN', 'COP'];
