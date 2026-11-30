import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { api } from '../../services/api';
import { ListaFallos, type FalloN8n } from './HistorialSalud';

interface Respuesta { horas: number; total: number; fallos: FalloN8n[]; porFlujo: { flujo: string; flujoId: string | null; total: number; ultimoError: string | null }[] }

const HORAS = [
  { h: 1, texto: '1 hora' },
  { h: 6, texto: '6 horas' },
  { h: 24, texto: '24 horas' },
  { h: 72, texto: '3 días' },
  { h: 168, texto: '7 días' },
];

/**
 * Las ejecuciones de n8n que fallaron, leídas de n8n en el momento: cuántas
 * por flujo y cada una con su paso, su error y el enlace para abrirla.
 * Tocar un flujo deja solo los suyos.
 */
export const FallosN8n: React.FC<{ onCerrar: () => void }> = ({ onCerrar }) => {
  const [horas, setHoras] = useState(24);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState('');
  const [flujo, setFlujo] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    setDatos(null); setError(''); setFlujo(null);
    api.get<Respuesta>(`/plataforma/salud/n8n/fallos?horas=${horas}`)
      .then(r => { if (vivo) setDatos(r); })
      .catch(e => { if (vivo) setError((e as Error)?.message || 'No se pudieron leer los fallos de n8n'); });
    return () => { vivo = false; };
  }, [horas]);

  const chip = (activo: boolean) => `px-3 py-1.5 rounded-full text-[0.75rem] font-bold whitespace-nowrap cursor-pointer transition ${activo ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:border-slate-300'}`;
  const clave = (f: { flujoId: string | null; flujo: string }) => f.flujoId ?? f.flujo;
  const lista = datos ? (flujo ? datos.fallos.filter(f => clave(f) === flujo) : datos.fallos) : [];

  return (
    <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-neutral-900 p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold">Ejecuciones de n8n que fallaron</h4>
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Leídas de n8n ahora mismo. Cada una dice en qué flujo y en qué paso se rompió, y lo que dijo el error.</p>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar py-0.5" role="radiogroup" aria-label="Desde hace">
        {HORAS.map(x => (
          <button key={x.h} type="button" role="radio" aria-checked={horas === x.h} onClick={() => setHoras(x.h)} className={chip(horas === x.h)}>{x.texto}</button>
        ))}
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}
      {!datos && !error && <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Preguntándole a n8n…</p>}
      {datos && !datos.total && <p className="py-4 text-center text-xs text-slate-400">Ninguna ejecución falló en este tiempo.</p>}

      {datos && datos.total > 0 && (
        <>
          <div className="space-y-1">
            <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300 tabular-nums"><b>{datos.total}</b> {datos.total === 1 ? 'falló' : 'fallaron'}. Por flujo:</p>
            <ul className="flex flex-wrap gap-1.5">
              {datos.porFlujo.map(g => (
                <li key={clave(g)}>
                  <button type="button" onClick={() => setFlujo(flujo === clave(g) ? null : clave(g))} aria-pressed={flujo === clave(g)}
                    title={g.ultimoError ?? undefined} className={`${chip(flujo === clave(g))} inline-flex items-center gap-1`}>
                    {g.flujo} <span className="tabular-nums opacity-70">{g.total}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <ListaFallos fallos={lista} max={20} />
        </>
      )}
    </div>
  );
};
