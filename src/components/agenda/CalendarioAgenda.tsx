import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, Car, Move, Check } from 'lucide-react';
import type { Appointment, DiaDeHorario } from '../../types';
import type { SalonStaff } from '../../context/AppContext';
import { useSedes } from '../../hooks/useSedes';
import { SelectorSede } from '../ui/SelectorSede';
import { hora12 } from '../../utils/hora';
import { recibeCitas } from '../../utils/recibeCitas';
import { trabajaEn } from '../../utils/quienHace';

/**
 * La Agenda como calendario: columnas por día (o por especialista en la vista
 * de un día) y cada cita como un bloque del color de quien la atiende, a la
 * altura de su hora y del largo de su duración.
 *
 * - Tocar una cita abre su detalle (y desde ahí su ficha).
 * - Tocar un hueco abre «Nueva cita» con ese día, esa hora y, en la vista de
 *   un día, esa especialista ya puestos.
 * - Las horas en que el salón no abre se ven rayadas; la línea roja es ahora.
 * - Con varias sedes se elige una: nada se mezcla entre sedes.
 * - «Mover citas»: se arrastra una cita a otra hora, otro día o (en la vista
 *   de un día) otra especialista. Quien la recibe confirma antes de guardar.
 */

export type VistaCalendario = 'dia' | 'tres' | 'semana';

/** Lo que se recuerda en este aparato: la última vista elegida */
const CLAVE_VISTA = 'lalan.agenda.vistaCalendario';
/** Alto de una hora en la cuadrícula */
const PX_HORA = 56;
/** Al tocar un hueco, la hora se redondea a la media hora */
const PASO_MIN = 30;
/** Si el salón no tiene horario cargado */
const HORA_INICIO = 8;
const HORA_FIN = 20;
/** En la vista de un día, ancho mínimo de cada especialista (en el teléfono se desliza de lado) */
const ANCHO_MIN_COLUMNA = 132;
/** El ancho del teléfono: ahí arranca en 3 días, como Google Calendar */
const ANCHO_TELEFONO = 640;
const SIN_ASIGNAR = '__sin__';
/** Al arrastrar, la hora salta de 15 en 15 minutos */
const PASO_ARRASTRE_MIN = 15;
/** Cuánto hay que mover el dedo para que sea arrastre y no toque */
const UMBRAL_ARRASTRE_PX = 6;
/** Cerca del borde de arriba o de abajo, la cuadrícula se desliza sola */
const BORDE_DESLIZAR_PX = 40;
const PASO_DESLIZAR_PX = 12;
/** Las que todavía se pueden mover (las atendidas, completadas o canceladas no) */
const ESTADOS_MOVIBLES = ['pending', 'confirmed', 'confirmed_by_ai'];

/** Colores de las especialistas: distintos entre sí y legibles en claro y oscuro */
const PALETA = ['#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6', '#ef4444', '#84cc16', '#f97316'];
const GRIS = '#94a3b8';

const pad = (n: number) => String(n).padStart(2, '0');
const claveDe = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fechaDe = (clave: string) => new Date(`${clave}T12:00:00`);
const sumarDias = (clave: string, n: number) => { const d = fechaDe(clave); d.setDate(d.getDate() + n); return claveDe(d); };
const minutosDe = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hhmmDe = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const lunesDe = (clave: string) => { const d = fechaDe(clave); const dow = (d.getDay() + 6) % 7; return sumarDias(clave, -dow); };

function leerVista(): VistaCalendario {
  try {
    const v = localStorage.getItem(CLAVE_VISTA);
    if (v === 'dia' || v === 'tres' || v === 'semana') return v;
  } catch { /* sin almacenamiento */ }
  return typeof window !== 'undefined' && window.innerWidth < ANCHO_TELEFONO ? 'tres' : 'semana';
}

/** Una columna de la cuadrícula: un día, o una especialista en la vista de un día */
interface Columna {
  clave: string;
  fecha: string;
  titulo: string;
  subtitulo?: string;
  color?: string;
  staffId?: string;
  /** Esa especialista no viene ese día */
  apagada?: boolean;
  citas: Appointment[];
}

/** Las citas que se pisan se reparten el ancho, como en Google Calendar */
function acomodar(citas: Appointment[]): Map<string, { col: number; de: number }> {
  const orden = [...citas].sort((a, b) => minutosDe(a.time) - minutosDe(b.time) || b.durationMinutes - a.durationMinutes);
  const res = new Map<string, { col: number; de: number }>();
  let grupo: { id: string; col: number }[] = [];
  let finGrupo = -1;
  let finesCol: number[] = [];
  const cerrar = () => { const de = finesCol.length || 1; grupo.forEach(g => res.set(g.id, { col: g.col, de })); grupo = []; finesCol = []; };
  for (const c of orden) {
    const ini = minutosDe(c.time);
    const fin = ini + Math.max(c.durationMinutes || 30, 15);
    if (ini >= finGrupo) { cerrar(); finGrupo = -1; }
    let col = finesCol.findIndex(f => f <= ini);
    if (col === -1) { col = finesCol.length; finesCol.push(fin); } else finesCol[col] = fin;
    grupo.push({ id: c.id, col });
    finGrupo = Math.max(finGrupo, fin);
  }
  cerrar();
  return res;
}

interface Props {
  citas: Appointment[];
  /** El día elegido (YYYY-MM-DD): la Agenda y el calendario van juntos */
  fecha: string;
  onFecha: (fecha: string) => void;
  especialistas: SalonStaff[];
  semanaSalon: DiaDeHorario[];
  /** Si la especialista viene ese día (vacaciones, horario propio) */
  estadoDe?: (e: SalonStaff, fecha: string) => { trabaja: boolean; detalle?: string };
  onAbrir: (cita: Appointment) => void;
  onNueva: (p: { fecha: string; hora: string; staffId?: string }) => void;
  /** Arrastrar una cita a otro sitio. Sin esto no sale «Mover citas» (quien no gestiona la agenda) */
  onMover?: (cita: Appointment, destino: { fecha: string; hora: string; staffId?: string }) => void;
  /** Lo que va al lado de los filtros (pendientes, recordar) */
  extra?: React.ReactNode;
}

export const CalendarioAgenda: React.FC<Props> = ({
  citas, fecha, onFecha, especialistas, semanaSalon, estadoDe, onAbrir, onNueva, onMover, extra,
}) => {
  const [vista, setVista] = useState<VistaCalendario>(leerVista);
  const cambiarVista = (v: VistaCalendario) => {
    setVista(v);
    try { localStorage.setItem(CLAVE_VISTA, v); } catch { /* sin almacenamiento */ }
  };

  // Sede: con una sola (o con la sede activa del menú) no hay selector
  const sedes = useSedes();
  const [sede, setSede] = useState('');
  const sedeValida = sedes.length > 1 && sedes.some(s => s.id === sede) ? sede : '';

  // Especialistas elegidas en los chips; vacío = todas
  const [elegidas, setElegidas] = useState<string[]>([]);
  const alternar = (id: string) => setElegidas(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]));

  const hoy = claveDe(new Date());

  // El equipo que atiende citas, en esta sede, cada una con su color fijo
  const equipo = useMemo(() => (especialistas ?? [])
    .filter(e => e.active && recibeCitas(e.atiendeCitas, e.role) && trabajaEn(e, sedeValida || null))
    .sort((a, b) => a.name.localeCompare(b.name)), [especialistas, sedeValida]);
  const colorDe = useMemo(() => {
    const m = new Map<string, string>();
    [...(especialistas ?? [])].sort((a, b) => a.id.localeCompare(b.id)).forEach((e, i) => m.set(e.id, PALETA[i % PALETA.length]));
    return (staffId?: string | null) => (staffId && m.get(staffId)) || GRIS;
  }, [especialistas]);

  // Los días a la vista
  const dias = useMemo(() => {
    if (vista === 'dia') return [fecha];
    if (vista === 'tres') return [fecha, sumarDias(fecha, 1), sumarDias(fecha, 2)];
    const lunes = lunesDe(fecha);
    return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  }, [vista, fecha]);

  // Las citas de esta sede y de las especialistas elegidas
  const visibles = useMemo(() => citas.filter(c => {
    if (sedeValida && c.locationId && c.locationId !== sedeValida) return false;
    if (elegidas.length && !elegidas.includes(c.staffId || SIN_ASIGNAR)) return false;
    return dias.includes(c.date);
  }), [citas, sedeValida, elegidas, dias]);

  const haySinAsignar = useMemo(() => citas.some(c => !c.staffId && dias.includes(c.date)
    && (!sedeValida || !c.locationId || c.locationId === sedeValida)), [citas, dias, sedeValida]);

  // Las columnas: por día, o por especialista cuando se ve un solo día
  const columnas = useMemo<Columna[]>(() => {
    if (vista === 'dia') {
      const gente = equipo.filter(e => !elegidas.length || elegidas.includes(e.id));
      const cols: Columna[] = gente.map(e => {
        const estado = estadoDe?.(e, fecha);
        return {
          clave: e.id, fecha, staffId: e.id, color: colorDe(e.id),
          titulo: e.name.split(' ')[0],
          subtitulo: estado && !estado.trabaja ? (estado.detalle || 'No viene') : e.role,
          apagada: estado ? !estado.trabaja : false,
          citas: visibles.filter(c => c.staffId === e.id),
        };
      });
      // Citas con alguien que ya no está en la lista (archivada, de otra sede)
      const conocidas = new Set(gente.map(e => e.id));
      const otras = visibles.filter(c => c.staffId && !conocidas.has(c.staffId));
      const porPersona = new Map<string, Appointment[]>();
      otras.forEach(c => porPersona.set(c.staffId as string, [...(porPersona.get(c.staffId as string) ?? []), c]));
      porPersona.forEach((lista, id) => cols.push({
        clave: id, fecha, staffId: id, color: colorDe(id), titulo: (lista[0].staffName || '').split(' ')[0] || 'Otra', citas: lista,
      }));
      const sin = visibles.filter(c => !c.staffId);
      if (sin.length || (haySinAsignar && (!elegidas.length || elegidas.includes(SIN_ASIGNAR)))) {
        cols.push({ clave: SIN_ASIGNAR, fecha, color: GRIS, titulo: 'Sin asignar', subtitulo: 'Falta quién la atiende', citas: sin });
      }
      if (cols.length > 1) return cols;
      return [{ clave: fecha, fecha, titulo: '', citas: visibles }];
    }
    return dias.map(d => ({ clave: d, fecha: d, titulo: d, citas: visibles.filter(c => c.date === d) }));
  }, [vista, equipo, elegidas, fecha, visibles, dias, colorDe, estadoDe, haySinAsignar]);
  const porEspecialista = vista === 'dia' && columnas.length > 1;

  // El rango de horas: el horario del salón, estirado si hay citas fuera de él
  const [horaIni, horaFin] = useMemo(() => {
    let ini = Infinity; let fin = -Infinity;
    semanaSalon.filter(d => d.abierto).forEach(d => d.tramos.forEach(t => {
      ini = Math.min(ini, minutosDe(t.desde)); fin = Math.max(fin, minutosDe(t.hasta));
    }));
    visibles.forEach(c => { const m = minutosDe(c.time); ini = Math.min(ini, m); fin = Math.max(fin, m + (c.durationMinutes || 30)); });
    const h0 = Number.isFinite(ini) ? Math.floor(ini / 60) : HORA_INICIO;
    const h1 = Number.isFinite(fin) ? Math.ceil(fin / 60) : HORA_FIN;
    return [Math.max(0, Math.min(h0, h1 - 1)), Math.min(24, Math.max(h1, h0 + 1))];
  }, [semanaSalon, visibles]);
  const horas = Array.from({ length: horaFin - horaIni }, (_, i) => horaIni + i);
  const altoTotal = horas.length * PX_HORA;
  const y = (min: number) => ((min - horaIni * 60) / 60) * PX_HORA;

  // Las franjas en que el salón está cerrado ese día (se ven rayadas)
  const cerradoEn = (clave: string) => {
    const dia = semanaSalon.find(d => d.dia === fechaDe(clave).getDay());
    if (!semanaSalon.length) return [] as [number, number][];
    if (!dia || !dia.abierto || !dia.tramos.length) return [[horaIni * 60, horaFin * 60]] as [number, number][];
    const tramos = [...dia.tramos].sort((a, b) => minutosDe(a.desde) - minutosDe(b.desde));
    const huecos: [number, number][] = [];
    let desde = horaIni * 60;
    tramos.forEach(t => { if (minutosDe(t.desde) > desde) huecos.push([desde, minutosDe(t.desde)]); desde = Math.max(desde, minutosDe(t.hasta)); });
    if (desde < horaFin * 60) huecos.push([desde, horaFin * 60]);
    return huecos;
  };

  // La hora de ahora (la línea roja), al minuto
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setAhora(new Date()), 60_000); return () => window.clearInterval(t); }, []);
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes();

  // Al abrir, se baja hasta la hora de ahora (o la primera cita)
  const cuerpo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cuerpo.current) return;
    const primera = visibles.reduce((m, c) => Math.min(m, minutosDe(c.time)), Infinity);
    const meta = dias.includes(hoy) ? minAhora - 60 : Number.isFinite(primera) ? primera - 30 : horaIni * 60;
    cuerpo.current.scrollTop = Math.max(0, y(meta));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, fecha]);

  // ── Mover citas: el modo, y la cita que se está arrastrando ─────────
  const [moviendo, setMoviendo] = useState(false);
  const columnasRef = useRef<(HTMLDivElement | null)[]>([]);
  const [arrastre, setArrastre] = useState<{
    cita: Appointment; x0: number; y0: number; offsetMin: number; movido: boolean;
    destino: { col: number; min: number } | null;
  } | null>(null);
  // Una cita que ya pasó y nadie atendió se puede pasar a más tarde: lo que
  // no se puede es dejarla en el pasado (eso lo revisa quien la mueve)
  const sePuedeMover = (c: Appointment) => ESTADOS_MOVIBLES.includes(c.status);

  const destinoEn = (x: number, yPx: number, offsetMin: number, dur: number) => {
    const col = columnasRef.current.findIndex(el => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return x >= r.left && x < r.right;
    });
    const el = columnasRef.current[col];
    if (col < 0 || !el || columnas[col]?.clave === SIN_ASIGNAR) return null;
    const r = el.getBoundingClientRect();
    const crudo = horaIni * 60 + ((yPx - r.top) / PX_HORA) * 60 - offsetMin;
    const min = Math.round(crudo / PASO_ARRASTRE_MIN) * PASO_ARRASTRE_MIN;
    return { col, min: Math.max(horaIni * 60, Math.min(min, horaFin * 60 - Math.min(dur, 60))) };
  };

  const empezarArrastre = (c: Appointment, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!moviendo || !sePuedeMover(c)) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastre({ cita: c, x0: e.clientX, y0: e.clientY, offsetMin: ((e.clientY - r.top) / PX_HORA) * 60, movido: false, destino: null });
  };
  const seguirArrastre = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!arrastre) return;
    const movido = arrastre.movido || Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) > UMBRAL_ARRASTRE_PX;
    if (!movido) return;
    // Cerca del borde, la cuadrícula baja o sube sola
    const caja = cuerpo.current?.getBoundingClientRect();
    if (caja && cuerpo.current) {
      if (e.clientY < caja.top + BORDE_DESLIZAR_PX) cuerpo.current.scrollTop -= PASO_DESLIZAR_PX;
      else if (e.clientY > caja.bottom - BORDE_DESLIZAR_PX) cuerpo.current.scrollTop += PASO_DESLIZAR_PX;
    }
    const destino = destinoEn(e.clientX, e.clientY, arrastre.offsetMin, arrastre.cita.durationMinutes || 30);
    setArrastre({ ...arrastre, movido, destino });
  };
  const soltarArrastre = () => {
    if (!arrastre) return;
    const { cita, movido, destino } = arrastre;
    setArrastre(null);
    if (!movido) { onAbrir(cita); return; }
    if (!destino || !onMover) return;
    const col = columnas[destino.col];
    const hora = hhmmDe(destino.min);
    const staffId = porEspecialista ? col.staffId : undefined;
    if (col.fecha === cita.date && hora === cita.time && (staffId === undefined || staffId === cita.staffId)) return;
    onMover(cita, { fecha: col.fecha, hora, ...(staffId && staffId !== cita.staffId ? { staffId } : {}) });
  };

  const paso = vista === 'semana' ? 7 : vista === 'tres' ? 3 : 1;
  const titulo = (() => {
    const a = fechaDe(dias[0]); const b = fechaDe(dias[dias.length - 1]);
    if (dias.length === 1) return a.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const mismoMes = a.getMonth() === b.getMonth();
    return `${a.getDate()}${mismoMes ? '' : ` ${a.toLocaleDateString('es-ES', { month: 'short' })}`} – ${b.getDate()} ${b.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}`;
  })();

  const tocarHueco = (col: Columna, e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const min = horaIni * 60 + Math.floor(((e.clientY - r.top) / PX_HORA) * 60 / PASO_MIN) * PASO_MIN;
    onNueva({ fecha: col.fecha, hora: hhmmDe(Math.max(0, Math.min(min, 23 * 60 + 30))), staffId: col.staffId });
  };

  const ancho = porEspecialista ? { minWidth: `${52 + columnas.length * ANCHO_MIN_COLUMNA}px` } : undefined;
  const opcionesVista: { id: VistaCalendario; label: string }[] = [
    { id: 'dia', label: 'Día' }, { id: 'tres', label: '3 días' }, { id: 'semana', label: 'Semana' },
  ];
  const chipsGente = [...equipo.map(e => ({ id: e.id, nombre: e.name.split(' ')[0], color: colorDe(e.id) })),
    ...(haySinAsignar ? [{ id: SIN_ASIGNAR, nombre: 'Sin asignar', color: GRIS }] : [])];

  return (
    <div id="agenda-calendario" className="rounded-3xl border border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xs overflow-hidden">
      {/* ── Navegar: hoy, antes y después, y la vista ─────────────────── */}
      <div className="px-3 pt-3 pb-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onFecha(hoy)}
          className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-neutral-700 text-xs font-bold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 ios-touch cursor-pointer">
          Hoy
        </button>
        <div className="flex items-center">
          <button type="button" aria-label="Antes" onClick={() => onFecha(sumarDias(fecha, -paso))}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 ios-touch cursor-pointer">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button type="button" aria-label="Después" onClick={() => onFecha(sumarDias(fecha, paso))}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 ios-touch cursor-pointer">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <h3 className="order-first sm:order-none w-full sm:w-auto sm:flex-1 text-base font-bold text-slate-900 dark:text-white capitalize min-w-0 truncate px-1 sm:px-0">{titulo}</h3>
        {onMover && (
          <button type="button" onClick={() => { setMoviendo(m => !m); setArrastre(null); }} aria-pressed={moviendo}
            className={`ml-auto sm:ml-0 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap flex items-center gap-1.5 ios-touch cursor-pointer border ${
              moviendo ? 'bg-[var(--primary)] text-white border-transparent' : 'border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800'
            }`}>
            {moviendo ? <><Check className="w-3.5 h-3.5" />Listo</> : <><Move className="w-3.5 h-3.5" />Mover citas</>}
          </button>
        )}
        <div className={`${onMover ? '' : 'ml-auto sm:ml-0 '}flex p-0.5 rounded-full bg-slate-100 dark:bg-neutral-800`} role="tablist" aria-label="Vista">
          {opcionesVista.map(o => (
            <button key={o.id} type="button" role="tab" aria-selected={vista === o.id} onClick={() => cambiarVista(o.id)}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-[0.75rem] font-bold whitespace-nowrap transition ios-touch cursor-pointer ${
                vista === o.id ? 'bg-white dark:bg-neutral-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 dark:text-neutral-400'
              }`}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Filtros: sede, especialistas (con su color) y avisos ──────── */}
      <div className="px-3 pb-2 flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
        <SelectorSede sedes={sedes} value={sedeValida} onChange={setSede} todas className="shrink-0 font-semibold text-slate-700 dark:text-neutral-200" />
        {extra}
        {chipsGente.length > 1 && (
          <button type="button" onClick={() => setElegidas([])}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ios-touch cursor-pointer border ${
              !elegidas.length ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent' : 'bg-white dark:bg-neutral-900 text-slate-600 dark:text-neutral-400 border-slate-200/80 dark:border-neutral-800'
            }`}>
            Todas
          </button>
        )}
        {chipsGente.length > 1 && chipsGente.map(g => {
          const activa = elegidas.includes(g.id);
          return (
            <button key={g.id} type="button" onClick={() => alternar(g.id)} aria-pressed={activa}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ios-touch cursor-pointer border flex items-center gap-1.5 ${
                activa ? 'text-slate-900 dark:text-white' : 'bg-white dark:bg-neutral-900 text-slate-600 dark:text-neutral-400 border-slate-200/80 dark:border-neutral-800'
              }`}
              style={activa ? { background: `${g.color}26`, borderColor: g.color } : undefined}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: g.color }} />
              {g.nombre}
            </button>
          );
        })}
      </div>

      {moviendo && (
        <div className="mx-3 mb-2 px-3 py-2 rounded-2xl bg-[var(--primary)]/10 text-[0.8125rem] text-slate-800 dark:text-neutral-100">
          <span className="font-bold">Arrastra una cita</span> a otra hora{porEspecialista ? ' o a otra especialista' : ' o a otro día'}. Antes de guardar te pregunto.
          <span className="block text-[0.75rem] text-slate-500 dark:text-neutral-400">Las que se están atendiendo, las completadas y las canceladas no se mueven. Una que ya pasó y no se atendió sí: pásala a una hora que venga.</span>
        </div>
      )}

      {/* ── La cuadrícula ─────────────────────────────────────────────── */}
      <div className="overflow-x-auto border-t border-slate-100 dark:border-neutral-800">
        <div style={ancho}>
          {/* Cabecera: los días (o las especialistas) */}
          <div className="flex border-b border-slate-100 dark:border-neutral-800">
            <div className="w-[52px] shrink-0" />
            {columnas.map(col => {
              if (porEspecialista) {
                return (
                  <div key={col.clave} className={`flex-1 min-w-0 px-1.5 py-2 text-center border-l border-slate-100 dark:border-neutral-800 ${col.apagada ? 'opacity-50' : ''}`}>
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: col.color }} />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{col.titulo}</span>
                    </div>
                    {col.subtitulo && <div className="text-[0.6875rem] text-slate-400 truncate">{col.subtitulo}</div>}
                  </div>
                );
              }
              if (!col.titulo) return <div key={col.clave} className="flex-1" />;
              const d = fechaDe(col.fecha);
              const esHoy = col.fecha === hoy;
              return (
                <button key={col.clave} type="button" onClick={() => { onFecha(col.fecha); cambiarVista('dia'); }}
                  title="Ver este día por especialista"
                  className="flex-1 min-w-0 py-1.5 flex flex-col items-center border-l border-slate-100 dark:border-neutral-800 ios-touch cursor-pointer hover:bg-slate-50 dark:hover:bg-neutral-800/60">
                  <span className={`text-[0.6875rem] font-bold uppercase ${esHoy ? 'text-[var(--primary)]' : 'text-slate-500 dark:text-neutral-400'}`}>
                    {d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')}
                  </span>
                  <span className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center text-base font-bold ${
                    esHoy ? 'bg-[var(--primary)] text-white' : 'text-slate-800 dark:text-neutral-100'
                  }`}>{d.getDate()}</span>
                </button>
              );
            })}
          </div>

          {/* Cuerpo: las horas y las citas */}
          <div ref={cuerpo} className="overflow-y-auto hide-scrollbar max-h-[calc(100dvh-280px)] min-h-[360px]">
            <div className="flex relative" style={{ height: altoTotal }}>
              {/* Las horas a la izquierda */}
              <div className="w-[52px] shrink-0 relative">
                {/* La hora de ahora, junto a la línea roja: así se entiende qué es */}
                {dias.includes(hoy) && minAhora >= horaIni * 60 && minAhora <= horaFin * 60 && (
                  <span className="absolute right-0.5 z-20 -translate-y-1/2 px-1 py-px rounded-md bg-rose-500 text-white text-[0.625rem] font-bold whitespace-nowrap"
                    style={{ top: y(minAhora) }} title="La hora de ahora">
                    {hora12(`${ahora.getHours()}:${ahora.getMinutes()}`).replace(/\s?[ap]\. m\./, '')}
                  </span>
                )}
                {horas.map((h, i) => i > 0 && (
                  <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[0.6875rem] text-slate-400 whitespace-nowrap" style={{ top: i * PX_HORA }}>
                    {hora12(`${h}:00`).replace(':00', '')}
                  </span>
                ))}
              </div>

              {columnas.map((col, iCol) => {
                const lugar = acomodar(col.citas);
                const esHoy = col.fecha === hoy;
                return (
                  <div key={col.clave}
                    ref={el => { columnasRef.current[iCol] = el; }}
                    onClick={(e) => { if (!moviendo) tocarHueco(col, e); }}
                    className={`flex-1 min-w-0 relative border-l border-slate-100 dark:border-neutral-800 cursor-pointer ${col.apagada ? 'bg-slate-50 dark:bg-neutral-800/30' : ''}`}
                    title={moviendo ? undefined : 'Toca un hueco para agendar a esa hora'}>
                    {/* Las líneas de cada hora */}
                    {horas.map((h, i) => (
                      <div key={h} className="absolute inset-x-0 border-t border-slate-100 dark:border-neutral-800" style={{ top: i * PX_HORA }} />
                    ))}
                    {/* Cerrado: rayado */}
                    {cerradoEn(col.fecha).map(([a, b]) => (
                      <div key={`${a}-${b}`} className="absolute inset-x-0 pointer-events-none bg-[repeating-linear-gradient(135deg,rgba(148,163,184,0.12)_0_6px,transparent_6px_12px)]"
                        style={{ top: y(a), height: y(b) - y(a) }} />
                    ))}
                    {/* Ahora */}
                    {esHoy && minAhora >= horaIni * 60 && minAhora <= horaFin * 60 && (
                      <div className="absolute inset-x-0 z-[5] pointer-events-none" style={{ top: y(minAhora) }} aria-hidden>
                        <div className="h-0.5 bg-rose-500" />
                        {(iCol === 0 || !porEspecialista) && <div className="absolute -left-1 -top-[4px] w-2.5 h-2.5 rounded-full bg-rose-500" />}
                      </div>
                    )}
                    {/* Arrastrando: dónde quedaría */}
                    {arrastre?.movido && arrastre.destino?.col === iCol && (() => {
                      const dur = Math.max(arrastre.cita.durationMinutes || 30, 15);
                      return (
                        <div className="absolute inset-x-1 z-30 pointer-events-none rounded-lg border-2 border-dashed border-[var(--primary)] bg-[var(--primary)]/15 px-1.5 py-1"
                          style={{ top: y(arrastre.destino.min) + 1, height: Math.max((dur / 60) * PX_HORA - 2, 18) }}>
                          <span className="block text-[0.75rem] font-bold text-slate-900 dark:text-white truncate">{hora12(hhmmDe(arrastre.destino.min))}</span>
                          <span className="block text-[0.6875rem] text-slate-600 dark:text-neutral-300 truncate">{arrastre.cita.clientName}</span>
                        </div>
                      );
                    })()}
                    {/* Las citas */}
                    {col.citas.map(c => {
                      const ini = minutosDe(c.time);
                      const dur = Math.max(c.durationMinutes || 30, 15);
                      const { col: n, de } = lugar.get(c.id) ?? { col: 0, de: 1 };
                      const color = colorDe(c.staffId);
                      const corta = dur < 45;
                      const pendiente = c.status === 'pending';
                      const cancelada = c.status === 'cancelled';
                      const movible = moviendo && sePuedeMover(c);
                      const arrastrada = arrastre?.movido && arrastre.cita.id === c.id;
                      return (
                        <button key={c.id} type="button"
                          onClick={(e) => { e.stopPropagation(); if (!moviendo || !movible) onAbrir(c); }}
                          onPointerDown={(e) => empezarArrastre(c, e)}
                          onPointerMove={seguirArrastre}
                          onPointerUp={soltarArrastre}
                          onPointerCancel={() => setArrastre(null)}
                          title={`${hora12(c.time)} · ${c.clientName} · ${c.serviceName} · ${c.staffName}`}
                          className={`absolute z-10 flex flex-col justify-start items-stretch rounded-lg px-1.5 py-1 text-left overflow-hidden ios-touch hover:z-30 hover:shadow-md transition-shadow select-none ${
                            cancelada ? 'opacity-45' : ''
                          } ${movible ? 'cursor-grab active:cursor-grabbing ring-2 ring-[var(--primary)]/40' : 'cursor-pointer'} ${
                            moviendo && !movible ? 'opacity-50' : ''
                          } ${arrastrada ? 'opacity-30' : ''}`}
                          style={{
                            top: y(ini) + 1,
                            height: Math.max((dur / 60) * PX_HORA - 2, 18),
                            left: `calc(${(n / de) * 100}% + 2px)`,
                            width: `calc(${100 / de}% - 4px)`,
                            background: pendiente ? '#fffbeb' : `${color}2e`,
                            borderLeft: `3px solid ${pendiente ? '#f59e0b' : color}`,
                            outline: pendiente ? '1px dashed #f59e0b' : undefined,
                            // En «Mover citas» el dedo arrastra la cita, no la pantalla
                            touchAction: movible ? 'none' : undefined,
                          }}>
                          <span className={`flex items-center gap-1 text-[0.6875rem] sm:text-[0.75rem] font-bold leading-tight text-slate-900 dark:text-white ${cancelada ? 'line-through' : ''} ${pendiente ? '!text-amber-900' : ''}`}>
                            {c.status === 'completed' && <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-600" />}
                            {pendiente && <AlertCircle className="w-3 h-3 shrink-0 text-amber-600" />}
                            {c.domicilio && <Car className="w-3 h-3 shrink-0 text-sky-600" />}
                            <span className="truncate">{c.clientName}</span>
                          </span>
                          {!corta && (
                            <span className={`block text-[0.6875rem] leading-tight truncate ${pendiente ? 'text-amber-800' : 'text-slate-600 dark:text-neutral-300'}`}>
                              {hora12(c.time)} · {c.serviceName}
                            </span>
                          )}
                          {!corta && !porEspecialista && dur >= 75 && (
                            <span className={`block text-[0.6875rem] leading-tight truncate ${pendiente ? 'text-amber-800' : 'text-slate-500 dark:text-neutral-400'}`}>
                              {pendiente ? 'Por confirmar' : c.staffId ? c.staffName : 'Sin especialista'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
