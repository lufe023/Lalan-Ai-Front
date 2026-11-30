import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, ChevronDown, ExternalLink, FileSpreadsheet, History, Loader2, Search, X } from 'lucide-react';
import { api } from '../../services/api';
import { horaDe } from '../../utils/hora';

export type EstadoSalud = 'ok' | 'aviso' | 'caido' | 'sin_configurar';
export interface FalloN8n { id: string; flujoId: string | null; flujo: string; nodo: string | null; error: string | null; cuando: string; url: string | null }
interface DatosEvento { ms?: number | null; enlaces?: { negocioId: string; texto: string }[]; fallos?: FalloN8n[] }
interface Evento {
  id: string; creadoEn: string; servicio: string; estado: EstadoSalud; antes: EstadoSalud | null; detalle: string | null;
  datos: DatosEvento | null; hastaEn: string | null; despues: EstadoSalud | null;
}
interface Resumen { servicio: string; caidas: number; avisos: number; minutosCaido: number; minutosAviso: number; ultimo: string | null }
interface Pagina { desde: string; hasta: string; eventos: Evento[]; hayMas: boolean; siguiente: string | null; total?: number; resumen?: Resumen[] }
export interface VistaEstado { texto: string; icono: React.FC<{ className?: string }>; clase: string }

type Periodo = 'hoy' | 'ayer' | '7' | '30' | '90' | 'rango';
const PERIODOS: { id: Periodo; texto: string }[] = [
  { id: 'hoy', texto: 'Hoy' },
  { id: 'ayer', texto: 'Ayer' },
  { id: '7', texto: '7 días' },
  { id: '30', texto: '30 días' },
  { id: '90', texto: '90 días' },
  { id: 'rango', texto: 'Elegir fechas' },
];
const ESTADOS: EstadoSalud[] = ['caido', 'aviso', 'ok', 'sin_configurar'];
const POR_PAGINA = 50;
const ESPERA_BUSQUEDA_MS = 350;
const DIA_MS = 86_400_000;

const inicioDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sumarDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const aInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const deInput = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };

function rangoDe(p: Periodo, desdeTxt: string, hastaTxt: string): { desde?: Date; hasta?: Date } {
  const hoy = inicioDelDia(new Date());
  switch (p) {
    case 'hoy': return { desde: hoy, hasta: sumarDias(hoy, 1) };
    case 'ayer': return { desde: sumarDias(hoy, -1), hasta: hoy };
    case 'rango': return { desde: desdeTxt ? deInput(desdeTxt) : undefined, hasta: hastaTxt ? sumarDias(deInput(hastaTxt), 1) : undefined };
    default: return { desde: new Date(Date.now() - Number(p) * DIA_MS), hasta: new Date(Date.now() + 60_000) };
  }
}

function tituloDelDia(d: Date): string {
  const hoy = inicioDelDia(new Date());
  const dif = Math.round((hoy.getTime() - inicioDelDia(d).getTime()) / DIA_MS);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Ayer';
  return d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== hoy.getFullYear() ? { year: 'numeric' } : {}) });
}

/** 95 → "1 h 35 min" */
export function tiempo(min: number): string {
  if (min < 1) return 'menos de 1 min';
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  if (h < 48) { const m = Math.round(min % 60); return m ? `${h} h ${m} min` : `${h} h`; }
  return `${Math.round(h / 24)} días`;
}

const fechaCorta = (iso: string) => `${new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' })}, ${horaDe(iso)}`;

/** Para Excel: "2026-11-29 20:35" en hora del equipo */
const fechaExcel = (iso: string) => { const d = new Date(iso); return `${aInput(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/**
 * El historial de la salud: solo los cambios de estado, del más nuevo al más
 * viejo, con filtros por servicio, estado, fechas y texto. Arriba, por
 * servicio, cuántas veces se cayó y cuánto tiempo estuvo mal (tocarlo filtra).
 * Cada cambio se abre para ver lo que se vio: los fallos de n8n con su enlace
 * y los clientes afectados con su ficha.
 */
export const HistorialSalud: React.FC<{
  servicios: { id: string; nombre: string; grupo?: string }[];
  grupos: { id: string; nombre: string }[];
  vista: Record<EstadoSalud, VistaEstado>;
  servicio: string;
  onServicio: (id: string) => void;
  onAbrirNegocio?: (id: string) => void;
}> = ({ servicios, grupos, vista, servicio, onServicio, onAbrirNegocio }) => {
  const [periodo, setPeriodo] = useState<Periodo>('7');
  const [desdeTxt, setDesdeTxt] = useState(aInput(sumarDias(new Date(), -7)));
  const [hastaTxt, setHastaTxt] = useState(aInput(new Date()));
  const [estados, setEstados] = useState<EstadoSalud[]>([]);
  const [busca, setBusca] = useState('');
  const [texto, setTexto] = useState('');
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [cabeza, setCabeza] = useState<Pick<Pagina, 'total' | 'resumen' | 'desde' | 'hasta'> | null>(null);
  const [siguiente, setSiguiente] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const pedido = useRef(0);

  useEffect(() => { const t = setTimeout(() => setTexto(busca.trim()), ESPERA_BUSQUEDA_MS); return () => clearTimeout(t); }, [busca]);

  const nombre = useCallback((id: string) => servicios.find(s => s.id === id)?.nombre ?? id, [servicios]);

  const consulta = useMemo(() => {
    const { desde, hasta } = rangoDe(periodo, desdeTxt, hastaTxt);
    const p = new URLSearchParams({ limite: String(POR_PAGINA) });
    if (desde) p.set('desde', desde.toISOString());
    if (hasta) p.set('hasta', hasta.toISOString());
    if (servicio) p.set('servicio', servicio);
    if (estados.length) p.set('estado', estados.join(','));
    if (texto) p.set('q', texto);
    return p.toString();
  }, [periodo, desdeTxt, hastaTxt, servicio, estados, texto]);

  const cargar = useCallback(async (cursor: string | null) => {
    const n = ++pedido.current;
    setCargando(true); setError('');
    try {
      const r = await api.get<Pagina>(`/plataforma/salud/historial?${consulta}${cursor ? `&cursor=${cursor}` : ''}`);
      if (n !== pedido.current) return;
      setEventos(prev => (cursor ? [...prev, ...r.eventos] : r.eventos));
      if (!cursor) setCabeza({ total: r.total, resumen: r.resumen, desde: r.desde, hasta: r.hasta });
      setSiguiente(r.siguiente);
    } catch (e) {
      if (n === pedido.current) setError((e as Error)?.message || 'No se pudo cargar el historial');
    } finally {
      if (n === pedido.current) setCargando(false);
    }
  }, [consulta]);

  useEffect(() => { setEventos([]); setSiguiente(null); setAbierto(null); void cargar(null); }, [cargar]);

  const porDia = useMemo(() => {
    const g: { dia: string; titulo: string; filas: Evento[] }[] = [];
    eventos.forEach(e => {
      const f = new Date(e.creadoEn);
      const dia = aInput(f);
      let u = g[g.length - 1];
      if (!u || u.dia !== dia) { u = { dia, titulo: tituloDelDia(f), filas: [] }; g.push(u); }
      u.filas.push(e);
    });
    return g;
  }, [eventos]);

  const alternarEstado = (e: EstadoSalud) => setEstados(prev => (prev.includes(e) ? prev.filter(x => x !== e) : [...prev, e]));
  const hayFiltros = !!servicio || estados.length > 0 || !!texto;
  const limpiar = () => { onServicio(''); setEstados([]); setBusca(''); setTexto(''); };

  /** Todo lo que cumple el filtro (no solo lo cargado), a un CSV que abre en Excel */
  const [bajando, setBajando] = useState(false);
  const exportar = async () => {
    setBajando(true);
    try {
      const todos: Evento[] = [];
      let cursor: string | null = null;
      const base = consulta.replace(`limite=${POR_PAGINA}`, 'limite=200');
      for (let vueltas = 0; vueltas < 50; vueltas++) {
        const r: Pagina = await api.get<Pagina>(`/plataforma/salud/historial?${base}${cursor ? `&cursor=${cursor}` : ''}`);
        todos.push(...r.eventos);
        cursor = r.siguiente;
        if (!cursor) break;
      }
      const celda = (x: string | number) => `"${String(x).replace(/"/g, '""')}"`;
      const cab = ['Fecha y hora', 'Servicio', 'Antes', 'Ahora', 'Detalle', 'Duró (min)', 'Siguió con', 'Fallos de n8n', 'Clientes'];
      const lineas = todos.map(e => [
        fechaExcel(e.creadoEn), nombre(e.servicio), e.antes ? vista[e.antes]?.texto ?? e.antes : '', vista[e.estado]?.texto ?? e.estado, e.detalle ?? '',
        e.hastaEn ? Math.round((new Date(e.hastaEn).getTime() - new Date(e.creadoEn).getTime()) / 60_000) : 'sigue así',
        e.despues ? vista[e.despues]?.texto ?? e.despues : '',
        (e.datos?.fallos ?? []).map(f => `${f.flujo}${f.nodo ? ` / ${f.nodo}` : ''}${f.error ? `: ${f.error}` : ''}`).join(' | '),
        (e.datos?.enlaces ?? []).map(x => x.texto).join(' | '),
      ].map(celda).join(';'));
      const blob = new Blob(['﻿' + [cab.map(celda).join(';'), ...lineas].join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `salud-${cabeza ? aInput(new Date(cabeza.desde)) : ''}-a-${cabeza ? aInput(new Date(cabeza.hasta)) : ''}${servicio ? `-${servicio}` : ''}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError((e as Error)?.message || 'No se pudo exportar');
    } finally { setBajando(false); }
  };

  const chip = (activo: boolean) => `px-3 py-1.5 rounded-full text-[0.75rem] font-bold whitespace-nowrap cursor-pointer transition ${activo ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:border-slate-300'}`;
  const campo = 'px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white dark:[color-scheme:dark]';
  const resumen = cabeza?.resumen ?? [];

  return (
    <div id="historial-salud" className="rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3 space-y-3 scroll-mt-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold flex items-center gap-1.5"><History className="w-4 h-4" /> Historial de cambios</h4>
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Solo se guarda cuando un servicio cambia de estado. Toca un cambio para ver lo que se vio en ese momento.</p>
        </div>
        <button type="button" onClick={() => void exportar()} disabled={bajando || !eventos.length}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
          {bajando ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />} Exportar a Excel
        </button>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <select value={servicio} onChange={e => onServicio(e.target.value)} aria-label="Servicio" className={`${campo} max-w-full`}>
          <option value="">Todos los servicios</option>
          {grupos.map(g => {
            const suyos = servicios.filter(s => (s.grupo ?? 'otros') === g.id);
            return suyos.length ? <optgroup key={g.id} label={g.nombre}>{suyos.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}</optgroup> : null;
          })}
        </select>
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar en el detalle (ej. 429, Instagram, token)…" aria-label="Buscar en el historial"
            className={`${campo} w-full pl-9 pr-8 py-2`} />
          {busca && (
            <button type="button" onClick={() => setBusca('')} aria-label="Borrar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer">
              <X className="w-3.5 h-3.5 text-slate-400" />
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5" role="radiogroup" aria-label="Periodo">
        {PERIODOS.map(p => (
          <button key={p.id} type="button" role="radio" aria-checked={periodo === p.id} onClick={() => setPeriodo(p.id)} className={chip(periodo === p.id)}>
            {p.id === 'rango' && <CalendarRange className="w-3 h-3 inline -mt-0.5 mr-1" />}{p.texto}
          </button>
        ))}
      </div>
      {periodo === 'rango' && (
        <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-slate-500">
          <label className="flex items-center gap-1.5">Desde <input type="date" value={desdeTxt} max={hastaTxt} onChange={e => setDesdeTxt(e.target.value)} className={campo} /></label>
          <label className="flex items-center gap-1.5">Hasta <input type="date" value={hastaTxt} min={desdeTxt} onChange={e => setHastaTxt(e.target.value)} className={campo} /></label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Estado">
        {ESTADOS.map(e => {
          const v = vista[e];
          const activo = estados.includes(e);
          return (
            <button key={e} type="button" aria-pressed={activo} onClick={() => alternarEstado(e)} className={`${chip(activo)} inline-flex items-center gap-1`}>
              <v.icono className={`w-3.5 h-3.5 ${activo ? '' : v.clase}`} /> {v.texto}
            </button>
          );
        })}
        {hayFiltros && (
          <button type="button" onClick={limpiar} className="text-[0.75rem] font-bold text-[var(--primary)] hover:underline cursor-pointer ml-1">Quitar filtros</button>
        )}
      </div>

      {/* Resumen del periodo: lo que más estuvo mal primero */}
      {resumen.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-slate-500 dark:text-neutral-400">En este periodo</p>
          <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
            {resumen.map(r => (
              <button key={r.servicio} type="button" onClick={() => onServicio(servicio === r.servicio ? '' : r.servicio)} aria-pressed={servicio === r.servicio}
                title={servicio === r.servicio ? 'Ver todos los servicios' : 'Ver solo este servicio'}
                className={`shrink-0 text-left rounded-xl border px-3 py-2 cursor-pointer transition ${servicio === r.servicio ? 'border-slate-900 dark:border-white' : 'border-slate-200 dark:border-neutral-700 hover:border-slate-300'}`}>
                <b className="block text-[0.75rem]">{nombre(r.servicio)}</b>
                <span className="block text-[0.6875rem] text-slate-600 dark:text-neutral-300 tabular-nums">
                  {r.caidas > 0 && <span className={vista.caido.clase}>{r.caidas} {r.caidas === 1 ? 'caída' : 'caídas'}</span>}
                  {r.caidas > 0 && r.avisos > 0 && ' · '}
                  {r.avisos > 0 && <span className={vista.aviso.clase}>{r.avisos} {r.avisos === 1 ? 'aviso' : 'avisos'}</span>}
                </span>
                <span className="block text-[0.6875rem] text-slate-400 tabular-nums">
                  {[r.minutosCaido >= 1 && `${tiempo(r.minutosCaido)} caído`, r.minutosAviso >= 1 && `${tiempo(r.minutosAviso)} en atención`].filter(Boolean).join(' · ') || 'poco tiempo'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {cabeza?.total !== undefined && (
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 tabular-nums">
          {cabeza.total === 0 ? 'Ningún cambio' : `${cabeza.total.toLocaleString('es-DO')} ${cabeza.total === 1 ? 'cambio' : 'cambios'}`}
          {servicio && <> de <b>{nombre(servicio)}</b></>} entre el {fechaCorta(cabeza.desde)} y el {fechaCorta(cabeza.hasta)}
        </p>
      )}

      {error && <p className="text-xs text-rose-600">{error}</p>}
      {!error && !eventos.length && !cargando && (
        <p className="py-6 text-center text-xs text-slate-400">{hayFiltros ? 'Ningún cambio con estos filtros en este periodo.' : 'No hubo cambios en este periodo: todo siguió igual.'}</p>
      )}

      {porDia.map(g => (
        <section key={g.dia} aria-label={g.titulo}>
          <h5 className="sticky top-0 z-[1] pt-2 pb-1 text-[0.6875rem] font-bold uppercase tracking-wide text-slate-400 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm first-letter:uppercase">{g.titulo}</h5>
          <ul className="divide-y divide-slate-100 dark:divide-neutral-800">
            {g.filas.map(e => {
              const v = vista[e.estado] ?? vista.sin_configurar;
              const va = e.antes ? vista[e.antes] : null;
              const duro = e.hastaEn ? (new Date(e.hastaEn).getTime() - new Date(e.creadoEn).getTime()) / 60_000 : null;
              const fallos = e.datos?.fallos ?? [];
              const enlaces = e.datos?.enlaces ?? [];
              const hayMas = fallos.length > 0 || enlaces.length > 0 || (e.detalle?.length ?? 0) > 140;
              const esAbierto = abierto === e.id;
              return (
                <li key={e.id} className="py-2">
                  <button type="button" onClick={() => setAbierto(esAbierto ? null : e.id)} aria-expanded={esAbierto}
                    className="w-full flex items-start gap-2 text-left text-xs cursor-pointer">
                    <v.icono className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${v.clase}`} />
                    <span className="flex-1 min-w-0">
                      <b>{nombre(e.servicio)}</b>{' · '}
                      {va && <span className={va.clase}>{va.texto} → </span>}<span className={`font-bold ${v.clase}`}>{v.texto}</span>
                      {e.detalle && <span className={`block text-slate-700 dark:text-neutral-200 ${esAbierto ? '' : 'line-clamp-2'}`}>{e.detalle}</span>}
                      <span className="block text-[0.6875rem] text-slate-400">
                        {duro === null ? 'Sigue así' : `Duró ${tiempo(duro)}${e.despues ? `, luego ${vista[e.despues]?.texto.toLowerCase() ?? e.despues}` : ''}`}
                        {fallos.length > 0 && ` · ${fallos.length} ${fallos.length === 1 ? 'fallo anotado' : 'fallos anotados'}`}
                        {enlaces.length > 0 && ` · ${enlaces.length} ${enlaces.length === 1 ? 'cliente' : 'clientes'}`}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 text-[0.6875rem] text-slate-400 whitespace-nowrap">
                      {horaDe(e.creadoEn)}
                      {hayMas && <ChevronDown className={`w-3.5 h-3.5 transition ${esAbierto ? 'rotate-180' : ''}`} />}
                    </span>
                  </button>
                  {esAbierto && (
                    <div className="mt-2 ml-5 space-y-2">
                      {fallos.length > 0 && <ListaFallos fallos={fallos} />}
                      {enlaces.length > 0 && (
                        <ul className="space-y-1">
                          {enlaces.map((x, i) => (
                            <li key={i}><button type="button" onClick={() => onAbrirNegocio?.(x.negocioId)} className="text-left text-[0.75rem] font-semibold text-[var(--primary)] hover:underline cursor-pointer">{x.texto} →</button></li>
                          ))}
                        </ul>
                      )}
                      {servicio !== e.servicio && (
                        <button type="button" onClick={() => onServicio(e.servicio)} className="text-[0.75rem] font-bold text-[var(--primary)] hover:underline cursor-pointer">Ver solo {nombre(e.servicio)} →</button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {cargando && <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</p>}
      {!cargando && siguiente && (
        <button type="button" onClick={() => void cargar(siguiente)} className="text-[0.8125rem] font-bold text-[var(--primary)] hover:underline cursor-pointer">
          Ver {POR_PAGINA} más (quedan {Math.max(0, (cabeza?.total ?? 0) - eventos.length).toLocaleString('es-DO')}) →
        </button>
      )}
    </div>
  );
};

/** Ejecuciones de n8n que fallaron: flujo, paso, error y el enlace para abrirla en n8n */
export const ListaFallos: React.FC<{ fallos: FalloN8n[]; max?: number }> = ({ fallos, max }) => {
  const [todos, setTodos] = useState(false);
  const visibles = max && !todos ? fallos.slice(0, max) : fallos;
  return (
    <div className="space-y-1">
      <ul className="space-y-1.5">
        {visibles.map(f => (
          <li key={f.id} className="rounded-lg bg-slate-50 dark:bg-neutral-800/60 px-2.5 py-1.5 text-[0.75rem]">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0"><b>{f.flujo}</b>{f.nodo && <span className="text-slate-500 dark:text-neutral-400"> · paso «{f.nodo}»</span>}</span>
              <span className="text-[0.6875rem] text-slate-400 whitespace-nowrap">{fechaCorta(f.cuando)}</span>
            </div>
            {f.error ? <p className="text-rose-700 dark:text-rose-300 break-words">{f.error}</p> : <p className="text-slate-400">Sin el mensaje del error (n8n no lo guardó o no se leyó).</p>}
            {f.url && (
              <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[0.6875rem] font-bold text-[var(--primary)] hover:underline">
                Abrir en n8n <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </li>
        ))}
      </ul>
      {max && fallos.length > max && (
        <button type="button" onClick={() => setTodos(t => !t)} className="text-[0.75rem] font-bold text-[var(--primary)] hover:underline cursor-pointer">
          {todos ? 'Ver menos' : `Ver los ${fallos.length}`}
        </button>
      )}
    </div>
  );
};
