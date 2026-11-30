import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Check, Loader2, Search, Sparkles, X } from 'lucide-react';
import { IOSModal } from '../ui/IOSModal';
import { useConfirmar } from '../ui/ModalConfirmar';
import { useApp } from '../../context/AppContext';
import { useSedeActiva } from '../../context/SedeActivaContext';
import { MiniaturaCatalogo } from './FotoDelCatalogo';
import { serviciosApi, type ServicioParaLimpiar } from '../../services/limpiarServicios';

/**
 * «Quitar los que no haces». Al configurar, muchas dueñas se quedan con
 * servicios que no hacen y no saben cómo sacarlos uno por uno. Aquí los ve
 * todos, toca los que no hace (o «los que nunca se han usado» de un toque) y
 * se archivan juntos. Nada se borra: van a «Archivados» y se deshace ahí
 * mismo. Dentro de una sede se quitan solo de esa sede.
 */
export const QuitarLosQueNoHaces: React.FC<{ abierto: boolean; onCerrar: () => void }> = ({ abierto, onCerrar }) => {
  const { recargarCatalogo, showToast, categoriaPorClave, settings } = useApp();
  const { actual: sedeActual, varias } = useSedeActiva();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [lista, setLista] = useState<ServicioParaLimpiar[] | null>(null);
  const [error, setError] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [buscar, setBuscar] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  /** Lo último que se archivó aquí, para «Deshacer» sin ir a buscarlo */
  const [hecho, setHecho] = useState<{ ids: string[]; nombres: string[] } | null>(null);
  const avisoHecho = useRef<HTMLDivElement>(null);
  // Al archivar, la lista estaba abajo: se sube al aviso con «Deshacer»
  useEffect(() => { if (hecho) avisoHecho.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [hecho]);
  const soloEnSede = !!(varias && sedeActual);
  const asistente = settings.aiAgentName || 'Lalan';

  const cargar = useCallback(async () => {
    setError('');
    try { setLista(await serviciosApi.paraLimpiar()); }
    catch (e) { setError((e as Error).message || 'No pude cargar tus servicios.'); setLista([]); }
  }, []);
  useEffect(() => {
    if (!abierto) return;
    setLista(null); setMarcados(new Set()); setHecho(null); setBuscar('');
    void cargar();
  }, [abierto, cargar, sedeActual?.id]);

  const sinUso = useMemo(() => (lista ?? []).filter(s => s.sinUso), [lista]);
  const texto = buscar.trim().toLowerCase();
  const grupos = useMemo(() => {
    const m = new Map<string, ServicioParaLimpiar[]>();
    for (const s of lista ?? []) {
      if (texto && !s.name.toLowerCase().includes(texto)) continue;
      const g = s.categoryName || 'Otros';
      m.set(g, [...(m.get(g) ?? []), s]);
    }
    return [...m.entries()];
  }, [lista, texto]);

  const alternar = (id: string) => setMarcados(m => {
    const n = new Set(m);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const todosSinUsoMarcados = sinUso.length > 0 && sinUso.every(s => marcados.has(s.id));
  const marcarSinUso = () => setMarcados(m => {
    const n = new Set(m);
    for (const s of sinUso) { if (todosSinUsoMarcados) n.delete(s.id); else n.add(s.id); }
    return n;
  });

  const elegidos = (lista ?? []).filter(s => marcados.has(s.id));
  const conHistorial = elegidos.filter(s => !s.sinUso);
  const quedan = (lista?.length ?? 0) - elegidos.length;

  const archivar = async () => {
    if (!elegidos.length) return;
    const nombres = elegidos.map(s => s.name);
    const ok = await confirmar({
      titulo: elegidos.length === 1
        ? `¿Archivar «${nombres[0]}»?`
        : `¿Archivar ${elegidos.length} servicios${soloEnSede ? ` en ${sedeActual!.name}` : ''}?`,
      mensaje: (
        <span className="block space-y-1.5">
          <span className="block">
            {soloEnSede
              ? `Dejan de ofrecerse en ${sedeActual!.name}; las demás sedes no cambian.`
              : `Salen del catálogo, la Vitrina y los chats de ${asistente}.`}
            {' '}No se borra nada: quedan en «Archivados» y los devuelves cuando quieras.
          </span>
          {conHistorial.length > 0 && (
            <span className="block font-semibold text-amber-700 dark:text-amber-300">
              {conHistorial.length === 1 ? `«${conHistorial[0].name}» ya tiene` : `${conHistorial.length} de ellos ya tienen`} citas o ventas: se guardan enteras.
            </span>
          )}
          {quedan === 0 && <span className="block font-semibold text-rose-600">Te quedas sin servicios: {asistente} no tendrá nada que ofrecer.</span>}
        </span>
      ),
      textoConfirmar: elegidos.length === 1 ? 'Archivar' : `Archivar ${elegidos.length}`,
      icono: <Archive className="w-7 h-7" aria-hidden="true" />,
    });
    if (!ok) return;
    setTrabajando(true);
    try {
      const r = await serviciosApi.archivarVarios(elegidos.map(s => s.id));
      setHecho({ ids: r.ids, nombres });
      setLista(l => (l ?? []).filter(s => !marcados.has(s.id)));
      setMarcados(new Set());
      await recargarCatalogo();
    } catch (e) {
      showToast('No se pudo archivar', (e as Error).message || 'Intenta de nuevo.', 'warning');
    } finally {
      setTrabajando(false);
    }
  };

  const deshacer = async () => {
    if (!hecho) return;
    setTrabajando(true);
    try {
      await serviciosApi.restaurarVarios(hecho.ids);
      setHecho(null);
      await Promise.all([recargarCatalogo(), cargar()]);
      showToast('Listo', 'Volvieron al catálogo como estaban', 'success');
    } catch (e) {
      showToast('No se pudo deshacer', (e as Error).message || 'Búscalos en «Archivados».', 'warning');
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <IOSModal
      isOpen={abierto}
      onClose={onCerrar}
      title="Quitar los que no haces"
      subtitle={soloEnSede ? `Servicios de ${sedeActual!.name}` : 'Tus servicios'}
      forma="angosta"
      id="quitar-los-que-no-haces"
    >
      <div className="space-y-3 pb-24">
        <p className="text-[0.8125rem] text-slate-600 dark:text-neutral-300">
          Toca los que <b>no</b> haces y los archivo juntos. No se borra nada: van a «Archivados» y los devuelves con un toque.
        </p>

        {hecho && (
          <div ref={avisoHecho} role="status" className="scroll-mt-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center gap-3">
            <Check className="w-5 h-5 text-emerald-600 shrink-0" />
            <p className="flex-1 min-w-0 text-[0.8125rem] text-emerald-800 dark:text-emerald-200">
              {hecho.nombres.length === 1 ? `Archivé «${hecho.nombres[0]}».` : `Archivé ${hecho.nombres.length} servicios.`}
              {' '}Ya no salen en tu catálogo{soloEnSede ? ` de ${sedeActual!.name}` : ''}.
            </p>
            <button type="button" onClick={() => void deshacer()} disabled={trabajando}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[0.75rem] font-bold cursor-pointer disabled:opacity-60">
              <ArchiveRestore className="w-3.5 h-3.5" /> Deshacer
            </button>
          </div>
        )}

        {lista === null ? (
          <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
        ) : error ? (
          <p className="text-xs text-rose-600">{error}</p>
        ) : lista.length === 0 ? (
          <p className="py-8 text-center text-[0.8125rem] text-slate-500">No te queda ningún servicio{soloEnSede ? ` en ${sedeActual!.name}` : ''}.</p>
        ) : (
          <>
            {sinUso.length > 0 && (
              <button type="button" onClick={marcarSinUso} aria-pressed={todosSinUsoMarcados}
                className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-left cursor-pointer ios-touch ${todosSinUsoMarcados
                  ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900'}`}>
                <span className="p-2 rounded-xl bg-amber-500 text-white shrink-0"><Sparkles className="w-4 h-4" /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[0.8125rem] font-bold text-slate-900 dark:text-white">
                    {todosSinUsoMarcados
                      ? (sinUso.length === 1 ? 'Desmarcar el que nunca se ha usado' : 'Desmarcar los que nunca se han usado')
                      : (sinUso.length === 1 ? 'Marcar el que nunca se ha usado' : `Marcar los ${sinUso.length} que nunca se han usado`)}
                  </span>
                  <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                    Sin una cita ni una venta. Desmarca después los que sí haces.
                  </span>
                </span>
              </button>
            )}

            {lista.length > 8 && (
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="text" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar un servicio..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]" />
              </div>
            )}

            {grupos.map(([categoria, servicios]) => (
              <section key={categoria} className="space-y-1.5">
                <h3 className="px-1 text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">{categoria}</h3>
                <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 divide-y divide-slate-100 dark:divide-neutral-800">
                  {servicios.map(s => {
                    const m = marcados.has(s.id);
                    return (
                      <button key={s.id} type="button" onClick={() => alternar(s.id)} aria-pressed={m}
                        className={`w-full flex items-center gap-3 p-3 text-left cursor-pointer transition ${m ? 'bg-rose-50/70 dark:bg-rose-950/20' : ''}`}>
                        <span className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${m ? 'bg-rose-500 border-rose-500' : 'border-slate-300 dark:border-neutral-600'}`}>
                          {m && <X className="w-4 h-4 text-white" strokeWidth={3} />}
                        </span>
                        <MiniaturaCatalogo
                          fotoId={s.fotoId ?? null} encuadre={null} esVideo={false} nombre={s.name}
                          icono={(s.category && categoriaPorClave('service', s.category)?.icon) || '✨'}
                          color={s.color || '#94a3b8'} className="w-9 h-9" pideFoto={false}
                        />
                        <span className="flex-1 min-w-0">
                          <span className={`block text-[0.875rem] font-semibold truncate ${m ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>{s.name}</span>
                          <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                            {s.sinUso
                              ? 'Nunca se ha usado'
                              : [s.citas ? `${s.citas} ${s.citas === 1 ? 'cita' : 'citas'}` : '', s.ventas ? `${s.ventas} ${s.ventas === 1 ? 'venta' : 'ventas'}` : ''].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </>
        )}
      </div>

      {(lista?.length ?? 0) > 0 && (
        <div className="sticky bottom-0 -mx-4 px-4 pt-3 pb-2 bg-gradient-to-t from-white dark:from-neutral-950 via-white dark:via-neutral-950 to-transparent">
          <button type="button" onClick={() => void archivar()} disabled={!elegidos.length || trabajando}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-rose-600 text-white text-[0.875rem] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-default">
            {trabajando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
            {elegidos.length ? `Archivar ${elegidos.length === 1 ? '1 servicio' : `${elegidos.length} servicios`}` : 'Toca los que no haces'}
          </button>
        </div>
      )}
      {modalConfirmar}
    </IOSModal>
  );
};

/** El aviso de arriba se cierra con la X y vuelve en dos semanas (por sede) */
const CLAVE_AVISO = 'lalan_aviso_sin_uso_oculto_hasta';
const DIAS_AVISO = 14;
function avisoOculto(sede: string): boolean {
  try { return Number(localStorage.getItem(`${CLAVE_AVISO}:${sede}`) ?? 0) > Date.now(); } catch { return false; }
}
function ocultarAviso(sede: string) {
  try { localStorage.setItem(`${CLAVE_AVISO}:${sede}`, String(Date.now() + DIAS_AVISO * 86_400_000)); } catch { /* sin almacenamiento: solo por ahora */ }
}
/** Con cuántos servicios sin usar se le pregunta sola */
const MINIMO_PARA_AVISAR = 3;

/**
 * Arriba de la lista de servicios: si hay varios que nunca se han usado, lo
 * dice con el número y abre «Quitar los que no haces». Si no, queda el botón
 * pequeño para elegir varios y archivarlos.
 */
export const AvisoQuitarLosQueNoHaces: React.FC<{ cuantosServicios: number; onAbrir: () => void }> = ({ cuantosServicios, onAbrir }) => {
  const { actual: sedeActual } = useSedeActiva();
  const sede = sedeActual?.id ?? 'todas';
  const [sinUso, setSinUso] = useState(0);
  const [oculto, setOculto] = useState(() => avisoOculto(sede));
  useEffect(() => { setOculto(avisoOculto(sede)); }, [sede]);
  useEffect(() => {
    if (cuantosServicios < 2) { setSinUso(0); return; }
    let vivo = true;
    serviciosApi.paraLimpiar()
      .then(l => { if (vivo) setSinUso(l.filter(s => s.sinUso).length); })
      .catch(() => { if (vivo) setSinUso(0); });
    return () => { vivo = false; };
  }, [cuantosServicios, sede]);

  if (cuantosServicios < 2) return null;
  if (sinUso >= MINIMO_PARA_AVISAR && !oculto) {
    return (
      <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-start gap-3">
        <span className="p-2 rounded-xl bg-amber-500 text-white shrink-0"><Archive className="w-4 h-4" /></span>
        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <p className="text-[0.8125rem] font-bold text-slate-900 dark:text-white">
              {sinUso} servicios nunca se han usado{sedeActual ? ` en ${sedeActual.name}` : ''}
            </p>
            <p className="text-[0.6875rem] text-slate-600 dark:text-neutral-400">
              ¿Los haces todos? Los que no, quítalos de una vez: no se borra nada y los devuelves cuando quieras.
            </p>
          </div>
          <button type="button" onClick={onAbrir}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-[0.75rem] font-bold cursor-pointer ios-touch hover:bg-amber-600">
            Quitar los que no haces
          </button>
        </div>
        <button type="button" aria-label="Ocultar este aviso" onClick={() => { ocultarAviso(sede); setOculto(true); }}
          className="p-1 -m-1 text-slate-400 hover:text-slate-600 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }
  return (
    <div className="flex justify-end">
      <button type="button" onClick={onAbrir}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 text-[0.75rem] font-semibold cursor-pointer ios-touch hover:border-[var(--primary)]">
        <Archive className="w-3.5 h-3.5" /> Quitar los que no haces
      </button>
    </div>
  );
};
