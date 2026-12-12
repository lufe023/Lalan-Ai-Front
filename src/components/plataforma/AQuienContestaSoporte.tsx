import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Loader2, MessageCircle, Search, Smartphone, Store, Undo2 } from 'lucide-react';
import { api } from '../../services/api';
import { numeroBonito } from '../../services/lineaSoporte';

export type ModoSoporte = 'clientes_y_nuevos' | 'solo_clientes' | 'solo_elegidos';
export interface ContactoElegido { telefono: string; nombre: string }
type Hace = 'contesta' | 'avisa' | 'calla';
interface ContactoDeLaLinea {
  telefono: string;
  nombre: string | null;
  guardado: boolean;
  salon: { tenantId: string; nombre: string } | null;
  ultimo: string | null;
  lista: 'siempre' | 'nunca' | null;
  hace: Hace;
  /** La charla la empezaste tú desde el teléfono: Lalan no se mete hasta que la enciendas */
  delEquipo?: boolean;
}
interface Respuesta { contactos: ContactoDeLaLinea[]; agenda: number }

const MODOS: { id: ModoSoporte; titulo: string; texto: string }[] = [
  { id: 'clientes_y_nuevos', titulo: 'Dueñas de Lalan y gente nueva', texto: 'Contesta a las dueñas y sus equipos, y a los números que no tienes guardados (quien pregunta por Lalan).' },
  { id: 'solo_clientes', titulo: 'Solo dueñas de Lalan', texto: 'A la gente nueva no le contesta: te avisa para que le escribas tú.' },
  { id: 'solo_elegidos', titulo: 'Solo los que yo elija', texto: 'Contesta solo a los de «Siempre le contesta». Del resto te avisa, menos de tus contactos guardados.' },
];

const HACE: Record<Hace, { texto: string; clase: string }> = {
  contesta: { texto: 'Lalan le contesta', clase: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
  avisa: { texto: 'No le contesta, te avisa', clase: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
  calla: { texto: 'No le contesta', clase: 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300' },
};

const cuando = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  const hoy = new Date();
  return d.toDateString() === hoy.toDateString()
    ? `hoy ${d.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' })}`
    : d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
};

const mismo = (a: string, b: string) => a.replace(/\D/g, '').slice(-10) === b.replace(/\D/g, '').slice(-10);

/**
 * «A quién le contesta Lalan» en la línea de soporte, que es el teléfono de
 * alguien del equipo (con su familia y sus amigos). El modo, y la lista de
 * quien escribió hace poco con un toque para «Siempre» o «Nunca». Cada toque
 * se guarda en el momento.
 */
export const AQuienContestaSoporte: React.FC<{
  aQuien: ModoSoporte;
  siempre: ContactoElegido[];
  nunca: ContactoElegido[];
  /** Lo que quedó guardado */
  onGuardado: (a: { aQuien: ModoSoporte; siempre: ContactoElegido[]; nunca: ContactoElegido[] }) => void;
  onAbrirNegocio?: (tenantId: string) => void;
}> = ({ aQuien, siempre, nunca, onGuardado, onAbrirNegocio }) => {
  const [busca, setBusca] = useState('');
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tocando, setTocando] = useState<string | null>(null);

  const cargar = useCallback(async (q: string) => {
    setCargando(true); setError(null);
    try { setDatos(await api.get<Respuesta>(`/plataforma/soporte-pagos/contactos${q ? `?q=${encodeURIComponent(q)}` : ''}`)); }
    catch (e) { setError((e as Error)?.message || 'No se pudo cargar la lista'); }
    finally { setCargando(false); }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void cargar(busca.trim()), busca ? 350 : 0);
    return () => clearTimeout(t);
  }, [busca, cargar]);

  /** Solo lo de «a quién»: se guarda ya, sin tocar lo demás del formulario */
  const guardar = async (cambio: Partial<{ aQuien: ModoSoporte; siempre: ContactoElegido[]; nunca: ContactoElegido[] }>, quien: string) => {
    setTocando(quien); setError(null);
    try {
      const d = await api.put<{ ajuste: { aQuien: ModoSoporte; siempre: ContactoElegido[]; nunca: ContactoElegido[] } }>('/plataforma/soporte-pagos', cambio);
      onGuardado({ aQuien: d.ajuste.aQuien, siempre: d.ajuste.siempre, nunca: d.ajuste.nunca });
      await cargar(busca.trim());
    } catch (e) {
      setError((e as Error)?.message || 'No se pudo guardar');
    } finally {
      setTocando(null);
    }
  };

  /** Lo pone en una lista (o lo quita) */
  const elegir = (c: ContactoDeLaLinea, lista: 'siempre' | 'nunca' | null) => {
    const sin = (l: ContactoElegido[]) => l.filter((x) => !mismo(x.telefono, c.telefono));
    const el = { telefono: c.telefono, nombre: c.nombre ?? '' };
    return guardar({
      siempre: lista === 'siempre' ? [...sin(siempre), el] : sin(siempre),
      nunca: lista === 'nunca' ? [...sin(nunca), el] : sin(nunca),
    }, c.telefono);
  };

  /** Una charla que empezaste tú: que Lalan le conteste a esa persona desde ya */
  const encender = async (c: ContactoDeLaLinea) => {
    setTocando(c.telefono); setError(null);
    try {
      await api.post(`/plataforma/soporte-pagos/charlas/${c.telefono}/encender`, {});
      await cargar(busca.trim());
    } catch (e) {
      setError((e as Error)?.message || 'No se pudo encender a Lalan');
    } finally {
      setTocando(null);
    }
  };

  const contactos = datos?.contactos ?? [];

  return (
    <div className="space-y-3 pt-1">
      <div>
        <p className="text-[0.8125rem] font-bold">A quién le contesta Lalan</p>
        <p className="text-[0.6875rem] text-slate-500">Tus contactos guardados que no son de Lalan (tu familia, tus amigos) nunca los contesta, salvo que los pongas en «Siempre». Si le escribes tú primero a alguien desde el teléfono, Lalan no se mete en esa charla hasta que la enciendas aquí.</p>
      </div>
      <div className="grid sm:grid-cols-3 gap-2" role="radiogroup" aria-label="A quién le contesta Lalan">
        {MODOS.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={aQuien === m.id} disabled={tocando !== null} onClick={() => { if (m.id !== aQuien) void guardar({ aQuien: m.id }, `modo:${m.id}`); }}
            className={`text-left p-2.5 rounded-xl border cursor-pointer transition-colors ${aQuien === m.id ? 'border-[var(--primary)] bg-[var(--primary)]/5' : 'border-slate-200 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800/60'}`}>
            <span className="flex items-center gap-1.5 text-[0.8125rem] font-bold">
              <span className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${aQuien === m.id ? 'border-[var(--primary)] bg-[var(--primary)] shadow-[inset_0_0_0_2px_white] dark:shadow-[inset_0_0_0_2px_#171717]' : 'border-slate-300 dark:border-neutral-600'}`} />
              {m.titulo}
              {tocando === `modo:${m.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
            </span>
            <span className="block mt-1 text-[0.6875rem] text-slate-500 dark:text-neutral-400">{m.texto}</span>
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-slate-50 dark:bg-neutral-800/50 p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.75rem] font-bold">Quién escribió estos 30 días</p>
          <span className="text-[0.6875rem] text-slate-500">
            {datos && (datos.agenda > 0
              ? `${datos.agenda} contactos guardados en el teléfono`
              : 'La agenda del teléfono no ha llegado: marca a tu familia con «No contestarle»')}
          </span>
        </div>
        <label className="relative block">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={60} placeholder="Busca a alguien de tu agenda por nombre o número"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-sm" />
        </label>
        {error && <p className="text-xs text-rose-600">{error}</p>}
        {cargando && !datos && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>}
        {datos && contactos.length === 0 && (
          <p className="text-xs text-slate-500">{busca ? 'Nadie con ese nombre o número.' : 'Nadie ha escrito a la línea estos 30 días.'}</p>
        )}
        <ul className="divide-y divide-slate-200 dark:divide-neutral-700">
          {contactos.map((c) => {
            const h = c.delEquipo && c.hace === 'calla'
              ? { texto: 'La empezaste tú: Lalan no se mete', clase: HACE.calla.clase }
              : HACE[c.hace];
            const ocupado = tocando === c.telefono;
            return (
              <li key={c.telefono} className="py-2 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.8125rem] font-bold truncate">{c.nombre || numeroBonito(c.telefono)}</p>
                  <p className="text-[0.6875rem] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {c.nombre && <span>{numeroBonito(c.telefono)}</span>}
                    {c.guardado && <span className="inline-flex items-center gap-0.5"><Smartphone className="w-3 h-3" /> Guardado en tu teléfono</span>}
                    {c.salon && (onAbrirNegocio
                      ? <button type="button" onClick={() => onAbrirNegocio(c.salon!.tenantId)} className="inline-flex items-center gap-0.5 text-[var(--primary)] font-bold hover:underline cursor-pointer"><Store className="w-3 h-3" /> {c.salon.nombre}</button>
                      : <span className="inline-flex items-center gap-0.5"><Store className="w-3 h-3" /> {c.salon.nombre}</span>)}
                    {c.ultimo && <span>Escribió {cuando(c.ultimo)}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-[0.6875rem] font-bold px-2 py-0.5 rounded-full ${h.clase}`}>{h.texto}</span>
                  <a href={`https://wa.me/${c.telefono}`} target="_blank" rel="noreferrer" aria-label={`Abrir el chat con ${c.nombre || numeroBonito(c.telefono)} en WhatsApp`}
                    className="p-1.5 rounded-full text-slate-500 hover:bg-white dark:hover:bg-neutral-900"><MessageCircle className="w-4 h-4" /></a>
                  {ocupado ? <Loader2 className="w-4 h-4 animate-spin text-slate-400" /> : c.lista ? (
                    <button type="button" onClick={() => void elegir(c, null)} className="text-[0.6875rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 cursor-pointer">
                      <Undo2 className="w-3.5 h-3.5" /> Quitar de «{c.lista === 'siempre' ? 'Siempre' : 'Nunca'}»
                    </button>
                  ) : (
                    <>
                      {c.delEquipo && c.hace === 'calla' ? (
                        <button type="button" onClick={() => void encender(c)} className="text-[0.6875rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white cursor-pointer">
                          <Check className="w-3.5 h-3.5" /> Que Lalan le conteste
                        </button>
                      ) : c.hace !== 'contesta' && (
                        <button type="button" onClick={() => void elegir(c, 'siempre')} className="text-[0.6875rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white cursor-pointer">
                          <Check className="w-3.5 h-3.5" /> Que le conteste
                        </button>
                      )}
                      <button type="button" onClick={() => void elegir(c, 'nunca')} className="text-[0.6875rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-rose-600 cursor-pointer">
                        <Ban className="w-3.5 h-3.5" /> No contestarle
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {(siempre.length > 0 || nunca.length > 0) && (
          <p className="text-[0.6875rem] text-slate-500">
            {siempre.length > 0 && <>Siempre: {siempre.map((x) => x.nombre || numeroBonito(x.telefono)).join(', ')}. </>}
            {nunca.length > 0 && <>Nunca: {nunca.map((x) => x.nombre || numeroBonito(x.telefono)).join(', ')}.</>}
          </p>
        )}
      </div>
    </div>
  );
};
