import React, { useEffect, useState } from 'react';
import { Check, History, Loader2, Megaphone, Pencil, Search, X } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import { ComercialSalon, dia, nombreTipo, ORIGEN, ParaElegir, Tramo } from './tipos';

const CAMPO = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
const CHIP = 'px-3 py-1.5 rounded-full border text-[0.75rem] font-semibold cursor-pointer';
const chip = (activo: boolean) => `${CHIP} ${activo ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300'}`;

/** Lo elegido: un embajador (su equipo sale de él) o directo de un equipo */
export interface Eleccion { embajadorId: string | null; equipoId?: string; nombre?: string }

/**
 * «¿Quién lo trajo?»: buscar un embajador por nombre o código, o dejarlo
 * directo (de Lalan, o del equipo que se elija si hay varios).
 */
export const ElegirQuienLoTrajo: React.FC<{ valor: Eleccion; onCambio: (e: Eleccion) => void }> = ({ valor, onCambio }) => {
  const [q, setQ] = useState('');
  const [datos, setDatos] = useState<ParaElegir | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      api.get<ParaElegir>(`/plataforma/comercial/elegir${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
        .then(setDatos).catch((e) => setError((e as Error).message));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q]);
  if (error) return <p className="text-[0.75rem] text-rose-600" role="alert">{error}</p>;
  if (!datos) return <div className="flex items-center gap-2 text-[0.75rem] text-slate-500 dark:text-neutral-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando embajadores…</div>;
  const directo = !valor.embajadorId;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Directo, sin embajador">
        {datos.equipos.map((e) => {
          const activo = directo && (valor.equipoId ? valor.equipoId === e.id : datos.equipos[0]?.id === e.id);
          return (
            <button key={e.id} type="button" aria-pressed={activo} onClick={() => onCambio({ embajadorId: null, equipoId: e.id })} className={chip(activo)}>
              Directo · {e.esLalan ? 'Lalan' : e.nombre}
            </button>
          );
        })}
        {valor.embajadorId && (
          <span className={`${chip(true)} inline-flex items-center gap-1`}>
            <Megaphone className="w-3.5 h-3.5" /> {valor.nombre}
            <button type="button" onClick={() => onCambio({ embajadorId: null })} aria-label="Quitar el embajador" className="p-0.5 rounded-full hover:bg-black/15 cursor-pointer"><X className="w-3 h-3" /></button>
          </span>
        )}
      </div>
      <label className="relative block max-w-sm">
        <Search className="w-3.5 h-3.5 text-slate-400 dark:text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar embajador por nombre o código" aria-label="Buscar embajador"
          className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]" />
      </label>
      {datos.embajadores.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {datos.embajadores.filter((e) => e.id !== valor.embajadorId).slice(0, 12).map((e) => (
            <button key={e.id} type="button" onClick={() => { onCambio({ embajadorId: e.id, nombre: e.nombre }); setQ(''); }}
              className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-neutral-700 text-[0.75rem] cursor-pointer hover:border-[var(--primary)] text-left">
              + <b>{e.nombre}</b> <span className="text-slate-400 dark:text-neutral-500">· {nombreTipo(e.tipo)} · {e.codigo}{datos.equipos.length > 1 ? ` · ${e.equipo}` : ''}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{q.trim() ? 'Nadie con ese nombre o código.' : 'Todavía no hay embajadores. Se agregan en Plataforma → Comercial.'}</p>
      )}
    </div>
  );
};

/** Un tramo en palabras: «Ana (vendedor) · Equipo de Juan» o «Directo · Lalan» */
const quien = (t: Tramo) => (t.embajador
  ? <><b>{t.embajador.nombre}</b> <span className="text-slate-500 dark:text-neutral-400">({nombreTipo(t.embajador.tipo)}{t.equipo && !t.equipo.esLalan ? ` · ${t.equipo.nombre}` : ''})</span></>
  : <><b>Directo</b> <span className="text-slate-500 dark:text-neutral-400">· {t.equipo?.esLalan ? 'Lalan' : t.equipo?.nombre ?? 'sin equipo'}</span></>);

/**
 * En la ficha del salón: quién lo trajo hoy, el historial de cambios y, si
 * se registró solo, lo que escribió en «¿Quién te recomendó?». Cambiarlo
 * pide fecha y motivo; el tramo anterior no se borra.
 */
export const LoTrajo: React.FC<{ negocioId: string }> = ({ negocioId }) => {
  const { showToast } = useApp();
  const { puede } = usePuedeEquipo();
  const [d, setD] = useState<ComercialSalon | null>(null);
  const [error, setError] = useState('');
  const [cambio, setCambio] = useState<{ eleccion: Eleccion; desde: string; motivo: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);

  useEffect(() => {
    setD(null); setCambio(null); setError('');
    api.get<ComercialSalon>(`/plataforma/comercial/salones/${negocioId}`).then(setD).catch((e) => setError((e as Error).message));
  }, [negocioId]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cambio) return;
    setOcupado(true); setError('');
    try {
      const r = await api.post<ComercialSalon>(`/plataforma/comercial/salones/${negocioId}/asignacion`, {
        embajadorId: cambio.eleccion.embajadorId, equipoId: cambio.eleccion.embajadorId ? undefined : cambio.eleccion.equipoId,
        desde: new Date(`${cambio.desde}T00:00:00-04:00`).toISOString(), motivo: cambio.motivo.trim(),
      });
      setD(r); setCambio(null);
      showToast('Listo', 'Quedó anotado quién lo trajo. El tramo anterior sigue en el historial.', 'success');
    } catch (err) { setError((err as Error).message); } finally { setOcupado(false); }
  };

  if (error && !d) return <p className="text-[0.75rem] text-rose-600" role="alert">{error}</p>;
  if (!d) return null;
  const a = d.actual;
  const hoy = new Date().toLocaleDateString('en-CA');
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-neutral-800/50 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[0.8125rem] flex flex-wrap items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
          <span className="text-slate-500 dark:text-neutral-400">Lo trajo:</span>
          {a ? <>{quien(a)} <span className="text-slate-400 dark:text-neutral-500">· desde el {dia(a.desde)}</span></> : <span className="text-slate-500 dark:text-neutral-400">sin anotar (cuenta como directo de Lalan)</span>}
        </p>
        <div className="flex gap-1.5">
          {d.historial.length > 1 && (
            <button type="button" onClick={() => setVerHistorial((v) => !v)} aria-expanded={verHistorial}
              className="text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 cursor-pointer">
              <History className="w-3.5 h-3.5" /> Historial ({d.historial.length})
            </button>
          )}
          {puede('negocios.embajador') && !cambio && (
            <button type="button" onClick={() => setCambio({ eleccion: { embajadorId: a?.embajadorId ?? null, equipoId: a?.equipoId, nombre: a?.embajador?.nombre }, desde: hoy, motivo: '' })}
              className="text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 cursor-pointer">
              <Pencil className="w-3.5 h-3.5" /> Cambiar
            </button>
          )}
        </div>
      </div>
      {d.recomendoTexto && (
        <p className="text-[0.75rem] text-amber-700 dark:text-amber-300">
          Al registrarse escribió que la recomendó: <b>«{d.recomendoTexto}»</b>. Por confirmar: si es un embajador, ponlo con «Cambiar».
        </p>
      )}
      {verHistorial && (
        <ul className="space-y-1 border-t border-slate-200 dark:border-neutral-700 pt-2">
          {d.historial.map((t) => (
            <li key={t.id} className="text-[0.75rem] flex flex-wrap gap-x-1.5">
              <span className="text-slate-400 dark:text-neutral-500 tabular-nums">{dia(t.desde)} → {t.hasta ? dia(t.hasta) : 'hoy'}</span>
              <span>{quien(t)}</span>
              <span className="text-slate-400 dark:text-neutral-500">· {ORIGEN[t.origen]}{t.porNombre ? ` por ${t.porNombre}` : ''}</span>
              {t.motivo && <span className="text-slate-500 dark:text-neutral-400">· «{t.motivo}»</span>}
            </li>
          ))}
        </ul>
      )}
      {cambio && (
        <form onSubmit={guardar} className="space-y-2 border-t border-slate-200 dark:border-neutral-700 pt-2">
          <ElegirQuienLoTrajo valor={cambio.eleccion} onCambio={(eleccion) => setCambio({ ...cambio, eleccion })} />
          <div className="grid sm:grid-cols-[160px_1fr] gap-2">
            <label className="block space-y-1">
              <span className="text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300">Desde</span>
              <input type="date" required value={cambio.desde} onChange={(e) => setCambio({ ...cambio, desde: e.target.value })} className={CAMPO} />
            </label>
            <label className="block space-y-1">
              <span className="text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300">Por qué cambia</span>
              <input required minLength={3} maxLength={300} value={cambio.motivo} onChange={(e) => setCambio({ ...cambio, motivo: e.target.value })} placeholder="Ej.: la dueña dijo que la trajo Ana" className={CAMPO} />
            </label>
          </div>
          <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Las comisiones se cuentan por fechas: hasta el día anterior, con quien lo tenía; desde ese día, con el nuevo. Nada se borra.</p>
          {error && <p className="text-[0.75rem] font-semibold text-rose-600" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={ocupado || cambio.motivo.trim().length < 3}
              className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-[0.75rem] font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer">
              {ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Guardar el cambio
            </button>
            <button type="button" onClick={() => { setCambio(null); setError(''); }} className="px-3 py-1.5 rounded-lg text-[0.75rem] font-bold text-slate-500 dark:text-neutral-400 cursor-pointer">Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
};
