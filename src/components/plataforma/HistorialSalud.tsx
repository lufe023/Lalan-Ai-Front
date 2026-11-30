import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Search, X } from 'lucide-react';
import { api } from '../../services/api';
import { horaDe } from '../../utils/hora';
import { DatosSalud, Estado, FallosN8n, CuentasSinSalon, VISTA } from './saludVista';

interface Evento { id: string; creadoEn: string; servicio: string; estado: Estado; detalle: string | null; datos?: DatosSalud | null }
interface Respuesta { eventos: Evento[]; siguiente: string | null; resumen: { servicio: string; estado: Estado; veces: number }[] | null }
interface ServicioCorto { id: string; nombre: string; grupo?: string }
interface Grupo { id: string; nombre: string }

type Rango = '24h' | '7d' | '30d' | 'todo' | 'fechas';
const RANGOS: { id: Rango; nombre: string }[] = [
  { id: '24h', nombre: 'Últimas 24 h' }, { id: '7d', nombre: '7 días' }, { id: '30d', nombre: '30 días' },
  { id: 'todo', nombre: 'Todo' }, { id: 'fechas', nombre: 'Elegir fechas' },
];
const ESTADOS: Estado[] = ['caido', 'aviso', 'ok', 'sin_configurar'];
const HORA_MS = 3_600_000;
const ESPERA_BUSCAR_MS = 350;

const campoChico = 'h-10 px-3 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 text-[0.8125rem] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]';
const chip = (activa: boolean) => `shrink-0 h-8 px-3 rounded-full border text-[0.75rem] font-semibold flex items-center gap-1.5 cursor-pointer transition ${activa ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white' : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-800 text-slate-600 dark:text-neutral-300 hover:border-slate-300'}`;

/** "2026-11-29" (día local) → el instante de esa medianoche local */
const inicioDelDia = (dia: string) => new Date(`${dia}T00:00:00`);
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });

/**
 * El historial de la salud: cada vez que un servicio cambió de estado (o siguió
 * mal por otra causa), con filtros por servicio, estado, fechas y texto. Un
 * fallo de n8n se abre para ver el nodo, el error y el enlace a la ejecución.
 */
export const HistorialSalud: React.FC<{
  servicios: ServicioCorto[]; grupos: Grupo[];
  /** Servicio elegido desde su tarjeta («Ver historial») */
  servicio: string; onServicio: (id: string) => void;
}> = ({ servicios, grupos, servicio, onServicio }) => {
  const [estados, setEstados] = useState<Estado[]>([]);
  const [rango, setRango] = useState<Rango>('7d');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [texto, setTexto] = useState('');
  const [buscar, setBuscar] = useState('');
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const pedido = useRef(0);

  useEffect(() => { const t = setTimeout(() => setBuscar(texto.trim()), ESPERA_BUSCAR_MS); return () => clearTimeout(t); }, [texto]);

  const consulta = useCallback((despuesDe?: string) => {
    const p = new URLSearchParams();
    if (servicio) p.set('servicio', servicio);
    if (estados.length) p.set('estado', estados.join(','));
    const horas = rango === '24h' ? 24 : rango === '7d' ? 24 * 7 : rango === '30d' ? 24 * 30 : 0;
    if (horas) p.set('desde', new Date(Date.now() - horas * HORA_MS).toISOString());
    if (rango === 'fechas') {
      if (desde) p.set('desde', inicioDelDia(desde).toISOString());
      // «hasta» incluye ese día entero
      if (hasta) p.set('hasta', new Date(inicioDelDia(hasta).getTime() + 24 * HORA_MS).toISOString());
    }
    if (buscar) p.set('buscar', buscar);
    if (despuesDe) p.set('despuesDe', despuesDe);
    return `/plataforma/salud/historial?${p.toString()}`;
  }, [servicio, estados, rango, desde, hasta, buscar]);

  useEffect(() => {
    const n = ++pedido.current;
    setCargando(true);
    api.get<Respuesta>(consulta())
      .then((d) => { if (n === pedido.current) { setDatos(d); setError(''); } })
      .catch((e) => { if (n === pedido.current) setError(e?.message || 'No se pudo cargar el historial'); })
      .finally(() => { if (n === pedido.current) setCargando(false); });
  }, [consulta]);

  const cargarMas = async () => {
    if (!datos?.siguiente) return;
    const n = pedido.current;
    setCargando(true);
    try {
      const mas = await api.get<Respuesta>(consulta(datos.siguiente));
      if (n === pedido.current) setDatos({ ...mas, eventos: [...datos.eventos, ...mas.eventos], resumen: datos.resumen });
    } catch (e) { setError((e as Error)?.message || 'No se pudo cargar más'); } finally { setCargando(false); }
  };

  const nombre = (id: string) => servicios.find((s) => s.id === id)?.nombre ?? id;
  const conteo = (e: Estado) => (datos?.resumen ?? []).filter((r) => r.estado === e).reduce((t, r) => t + r.veces, 0);
  const alternarEstado = (e: Estado) => setEstados((xs) => (xs.includes(e) ? xs.filter((x) => x !== e) : [...xs, e]));
  const hayFiltros = !!servicio || estados.length > 0 || !!texto || rango !== '7d';
  const limpiar = () => { onServicio(''); setEstados([]); setTexto(''); setRango('7d'); setDesde(''); setHasta(''); };
  // Los servicios que más se pusieron mal en el rango (sin filtro de servicio)
  const peores = !servicio && datos?.resumen
    ? Object.entries(datos.resumen.filter((r) => r.estado === 'caido' || r.estado === 'aviso')
      .reduce<Record<string, number>>((t, r) => ({ ...t, [r.servicio]: (t[r.servicio] ?? 0) + r.veces }), {}))
      .sort((a, b) => b[1] - a[1]).slice(0, 4)
    : [];

  return (
    <div id="historial-salud" className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 space-y-3 scroll-mt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-bold">Historial</h4>
        {hayFiltros && (
          <button type="button" onClick={limpiar} className="text-[0.75rem] font-bold text-[var(--primary)] hover:underline cursor-pointer flex items-center gap-1"><X className="w-3.5 h-3.5" /> Quitar filtros</button>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label className="relative block">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en el detalle (un nodo, un error, una cuenta…)" aria-label="Buscar en el historial" className={`${campoChico} w-full pl-9`} />
        </label>
        <select value={servicio} onChange={(e) => onServicio(e.target.value)} aria-label="Servicio" className={campoChico}>
          <option value="">Todos los servicios</option>
          {grupos.map((g) => {
            const suyos = servicios.filter((s) => (s.grupo ?? 'otros') === g.id);
            return suyos.length ? <optgroup key={g.id} label={g.nombre}>{suyos.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</optgroup> : null;
          })}
        </select>
      </div>

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar -mx-1 px-1 pb-0.5 lg:flex-wrap" role="group" aria-label="Fechas">
        {RANGOS.map((r) => (
          <button key={r.id} type="button" onClick={() => setRango(r.id)} aria-pressed={rango === r.id} className={chip(rango === r.id)}>{r.nombre}</button>
        ))}
      </div>
      {rango === 'fechas' && (
        <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-slate-600 dark:text-neutral-300">
          <label className="flex items-center gap-1.5">Desde <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={campoChico} /></label>
          <label className="flex items-center gap-1.5">Hasta <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className={campoChico} /></label>
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar -mx-1 px-1 pb-0.5 lg:flex-wrap" role="group" aria-label="Estados">
        {ESTADOS.map((e) => {
          const v = VISTA[e];
          const activa = estados.includes(e);
          return (
            <button key={e} type="button" onClick={() => alternarEstado(e)} aria-pressed={activa} className={chip(activa)}>
              <v.icono className={`w-3.5 h-3.5 ${activa ? '' : v.clase}`} /> {v.texto}
              {datos?.resumen && <span className={`tabular-nums ${activa ? 'opacity-70' : 'text-slate-400'}`}>{conteo(e).toLocaleString('es-DO')}</span>}
            </button>
          );
        })}
      </div>

      {peores.length > 0 && (
        <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">
          Lo que más falló en este rango:{' '}
          {peores.map(([id, veces], i) => (
            <React.Fragment key={id}>
              {i > 0 && ' · '}
              <button type="button" onClick={() => onServicio(id)} className="font-bold text-[var(--primary)] hover:underline cursor-pointer">{nombre(id)} ({veces})</button>
            </React.Fragment>
          ))}
        </p>
      )}

      {error && <p className="text-xs text-rose-600">{error}</p>}
      {!datos && cargando && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>}
      {datos && datos.eventos.length === 0 && !cargando && (
        <p className="text-xs text-slate-500">Nada con esos filtros.{hayFiltros ? ' Prueba con un rango más largo o quita filtros.' : ''}</p>
      )}

      {datos && datos.eventos.length > 0 && (
        <ul className={`divide-y divide-slate-100 dark:divide-neutral-800 ${cargando ? 'opacity-60' : ''}`}>
          {datos.eventos.map((h) => {
            const v = VISTA[h.estado] ?? VISTA.sin_configurar;
            const tieneMas = !!(h.datos?.n8n?.length || h.datos?.cuentas?.length);
            const esteAbierto = abierto === h.id;
            return (
              <li key={h.id} className="py-1.5">
                <div className="flex items-start gap-2 text-xs">
                  <v.icono className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${v.clase}`} />
                  <span className="flex-1 min-w-0">
                    <button type="button" onClick={() => onServicio(h.servicio)} title="Ver solo este servicio" className="font-bold hover:underline cursor-pointer">{nombre(h.servicio)}</button>
                    {' '}· {v.texto}{h.detalle ? ` — ${h.detalle}` : ''}
                    {tieneMas && (
                      <button type="button" onClick={() => setAbierto(esteAbierto ? null : h.id)} aria-expanded={esteAbierto}
                        className="ml-1.5 inline-flex items-center gap-0.5 font-bold text-[var(--primary)] hover:underline cursor-pointer">
                        {esteAbierto ? 'Ocultar' : 'Ver detalle'} <ChevronDown className={`w-3.5 h-3.5 transition ${esteAbierto ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </span>
                  <span className="text-[0.6875rem] text-slate-400 whitespace-nowrap">{fechaCorta(h.creadoEn)}, {horaDe(h.creadoEn)}</span>
                </div>
                {esteAbierto && h.datos?.n8n && <div className="mt-2 ml-5"><FallosN8n fallos={h.datos.n8n} /></div>}
                {esteAbierto && h.datos?.cuentas && <div className="mt-2 ml-5"><CuentasSinSalon cuentas={h.datos.cuentas} /></div>}
              </li>
            );
          })}
        </ul>
      )}

      {datos?.siguiente && (
        <button type="button" onClick={() => void cargarMas()} disabled={cargando}
          className="w-full h-9 rounded-xl border border-slate-200 dark:border-neutral-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
          {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Cargar más
        </button>
      )}
    </div>
  );
};

