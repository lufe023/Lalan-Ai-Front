import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Loader2, X } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

interface GuiaResumen { nombre?: string; frases?: string[]; explicacion?: string; activa?: boolean; modulo?: string | null }
export interface PropuestaGuia {
  id: string; guiaId: string | null; accion: 'crear' | 'guardar' | 'restaurar';
  valores: GuiaResumen; antes: GuiaResumen | null;
  autorNombre: string; estado: 'pendiente' | 'aprobada' | 'rechazada'; nota: string | null;
  creadaEn: string; resueltaEn: string | null;
}

const fecha = (iso: string) => new Date(iso).toLocaleString('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const QUE: Record<PropuestaGuia['accion'], string> = { crear: 'Tarea nueva', guardar: 'Cambio', restaurar: 'Volver al original' };

/** Lo que cambia, en palabras: solo lo distinto a como está hoy */
function cambios(p: PropuestaGuia): string[] {
  if (p.accion === 'restaurar') return ['Lalan vuelve a usar la tarea como venía en la app (o la deja de conocer si era nueva).'];
  const a = p.antes ?? {}, v = p.valores ?? {};
  const fuera: string[] = [];
  if (v.nombre && v.nombre !== a.nombre) fuera.push(`Nombre: «${v.nombre}»`);
  const nuevas = (v.frases ?? []).filter((f) => !(a.frases ?? []).includes(f));
  const quitadas = (a.frases ?? []).filter((f) => !(v.frases ?? []).includes(f));
  if (nuevas.length) fuera.push(`Frases nuevas: ${nuevas.map((f) => `«${f}»`).join(', ')}`);
  if (quitadas.length) fuera.push(`Quita: ${quitadas.map((f) => `«${f}»`).join(', ')}`);
  if (v.explicacion !== undefined && v.explicacion !== a.explicacion) fuera.push(`Explicación: «${v.explicacion || '(vacía)'}»`);
  if (v.activa !== undefined && v.activa !== a.activa) fuera.push(v.activa ? 'La enciende' : 'La apaga');
  return fuera.length ? fuera : ['Sin cambios visibles en frases ni explicación.'];
}

/**
 * Lo que el equipo le propone enseñar a Lalan. El super admin lo aprueba (se
 * aplica en ese momento) o lo rechaza con una nota; el equipo ve cómo van
 * las suyas.
 */
export const PropuestasLalan: React.FC<{ esSuperAdmin: boolean; version: number; onAprobada: () => void }> = ({ esSuperAdmin, version, onAprobada }) => {
  const { showToast } = useApp();
  const [datos, setDatos] = useState<{ pendientes: PropuestaGuia[]; resueltas: PropuestaGuia[] } | null>(null);
  const [rechazando, setRechazando] = useState<{ id: string; nota: string } | null>(null);
  // Varias a la vez: cada una con su propio «ocupada»
  const [ocupadas, setOcupadas] = useState<Set<string>>(new Set());
  const ocupada = (id: string) => ocupadas.has(id);

  const cargar = useCallback(async () => { setDatos(await api.get('/asistente/guias/propuestas')); }, []);
  // Si una recarga falla se queda lo que ya se veía; solo la primera vez queda vacío
  useEffect(() => { void cargar().catch(() => setDatos((d) => d ?? { pendientes: [], resueltas: [] })); }, [cargar, version]);

  const resolver = async (id: string, aprobar: boolean, nota?: string) => {
    setOcupadas((s) => new Set(s).add(id));
    try {
      await api.post(`/asistente/guias/propuestas/${id}`, { aprobar, nota: nota?.trim() || undefined });
      showToast(aprobar ? 'Aprobada' : 'Rechazada', aprobar ? 'Lalan ya lo usa con todos los salones.' : 'Le avisé a quien la propuso.', 'success');
      setRechazando((r) => (r?.id === id ? null : r));
      if (aprobar) onAprobada();
    } catch (e) { showToast('No se pudo', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'); }
    // Ya quedó resuelta: si la lista no se recarga, no es un error de la aprobación
    try { await cargar(); } catch { /* se queda la lista que había */ }
    finally { setOcupadas((s) => { const n = new Set(s); n.delete(id); return n; }); }
  };

  if (!datos) return null;
  const { pendientes, resueltas } = datos;
  if (!pendientes.length && !resueltas.length) return null;

  return (
    <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5" aria-label="Propuestas del equipo">
      <b className="text-[0.875rem] flex items-center gap-1.5"><Clock className="w-4 h-4 text-amber-500" />
        {esSuperAdmin ? `Por aprobar (${pendientes.length})` : 'Lo que propusiste'}</b>
      {esSuperAdmin && !pendientes.length && <p className="text-[0.8125rem] text-slate-500">Nada pendiente.</p>}
      {(esSuperAdmin ? pendientes : [...pendientes, ...resueltas]).map((p) => (
        <div key={p.id} className="rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
            <b>{p.antes?.nombre ?? p.valores?.nombre ?? p.guiaId}</b>
            <span className="text-slate-400">· {QUE[p.accion]} · {p.autorNombre} · {fecha(p.creadaEn)}</span>
            {!esSuperAdmin && (
              <span className={`ml-auto px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold ${p.estado === 'aprobada' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : p.estado === 'rechazada' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'}`}>
                {p.estado === 'aprobada' ? 'Aprobada' : p.estado === 'rechazada' ? 'No aprobada' : 'Esperando'}
              </span>
            )}
          </div>
          <ul className="text-[0.75rem] text-slate-600 dark:text-neutral-300 list-disc pl-4 space-y-0.5">{cambios(p).map((c) => <li key={c}>{c}</li>)}</ul>
          {p.nota && <p className="text-[0.75rem] text-slate-500">Nota: {p.nota}</p>}
          {esSuperAdmin && (rechazando?.id === p.id ? (
            <div className="flex gap-2">
              <input autoFocus value={rechazando.nota} maxLength={500} onChange={(e) => setRechazando({ id: p.id, nota: e.target.value })} placeholder="Por qué no (le llega a quien la propuso)"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]" />
              <button type="button" disabled={ocupada(p.id)} onClick={() => void resolver(p.id, false, rechazando.nota)} className="px-3 rounded-lg bg-rose-600 text-white text-[0.75rem] font-bold cursor-pointer disabled:opacity-50">Rechazar</button>
              <button type="button" onClick={() => setRechazando(null)} className="px-2 text-[0.75rem] text-slate-500 cursor-pointer">Cancelar</button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" disabled={ocupada(p.id)} onClick={() => void resolver(p.id, true)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[0.75rem] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50">
                {ocupada(p.id) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Aprobar
              </button>
              <button type="button" onClick={() => setRechazando({ id: p.id, nota: '' })} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 text-[0.75rem] font-bold flex items-center gap-1 cursor-pointer"><X className="w-3.5 h-3.5" /> No aprobar</button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
};
