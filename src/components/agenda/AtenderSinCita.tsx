import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Armchair, Loader2, Ticket, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { usePlan } from '../../context/PlanContext';
import { useBusquedaDeClientas } from '../../hooks/useBusquedaDeClientas';
import { useDinero } from '../../hooks/useDinero';
import { useSedes } from '../../hooks/useSedes';
import { api } from '../../services/api';
import { sedeLocal } from '../../services/sedeLocal';
import { FotoClienta } from '../ui/FotoClienta';
import { IOSModal } from '../ui/IOSModal';
import { SedesDeClienta } from '../ui/SedesDeClienta';
import { SelectorSede } from '../ui/SelectorSede';

const CLIENTAS_SUGERIDAS = 6;
/** Los que caben en una visita (el servidor pone el mismo tope) */
const SERVICIOS_POR_VISITA = 6;
const CAMPO = 'w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]';
const ETIQUETA = 'block text-[0.75rem] font-bold text-slate-700 dark:text-slate-300 mb-1';

interface Respuesta { turno: { code: string } | null; nombre: string; clientId: string; appointmentId: string | null }

/**
 * «Atender sin cita»: alguien llegó sin avisar. Quién es, a qué viene y con
 * quién; nada de hora ni canal. Sale por una de dos puertas: se sienta ya
 * (queda en la agenda en atención, con su comanda abierta) o recibe un turno.
 */
export const AtenderSinCita: React.FC<{ abierto: boolean; onCerrar: () => void }> = ({ abierto, onCerrar }) => {
  const { clients, services, especialistas, loadEspecialistas, sala, loadSala, loadOpenFolios, showToast } = useApp();
  const { tieneModulo } = usePlan();
  const { dinero } = useDinero();
  const sedes = useSedes();
  const conSala = tieneModulo('sala_turnos');

  const [sede, setSede] = useState('');
  const [clientId, setClientId] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [staffId, setStaffId] = useState('');
  const [enviando, setEnviando] = useState<'ya' | 'turno' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useBusquedaDeClientas(clientId ? '' : nombre);

  const donde = sede || sedeLocal() || sedes[0]?.id || '';

  useEffect(() => {
    if (!abierto) return;
    setClientId(''); setNombre(''); setTelefono(''); setElegidos([]); setStaffId(''); setError(null);
    void loadEspecialistas();
    // Para decir quién está libre ahora mismo
    if (conSala) void loadSala();
  }, [abierto, conSala, loadEspecialistas, loadSala]);

  const deLaSede = useMemo(
    () => services.filter((s) => !donde || (s.locationId ? s.locationId === donde : !s.ocultoEn?.includes(donde))),
    [services, donde],
  );
  const equipo = useMemo(
    () => (especialistas ?? []).filter((e) => e.active && e.atiendeCitas !== false && (!donde || !e.sedes?.length || e.sedes.includes(donde))),
    [especialistas, donde],
  );
  const ocupadas = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of sala?.atendiendo ?? []) if (t.staffId) m.set(t.staffId, t.displayName);
    return m;
  }, [sala]);

  // Al cambiar de sede, lo que esa sede no ofrece se cae solo
  const servicios = elegidos.map((id) => deLaSede.find((s) => s.id === id)).filter((s): s is (typeof deLaSede)[number] => !!s);
  const personaValida = equipo.some((e) => e.id === staffId) ? staffId : '';
  const elegida = clientId ? clients.find((c) => c.id === clientId) : undefined;
  const texto = nombre.trim().toLowerCase();
  const digitos = texto.replace(/\D/g, '');
  const parecidas = !elegida && texto
    ? clients.filter((c) => c.name.toLowerCase().includes(texto) || (digitos.length >= 3 && c.phone.replace(/\D/g, '').includes(digitos))).slice(0, CLIENTAS_SUGERIDAS)
    : [];
  const listo = (!!elegida || nombre.trim().length > 1) && servicios.length > 0;

  const enviar = async (ahora: boolean) => {
    if (!listo || enviando) return;
    setEnviando(ahora ? 'ya' : 'turno'); setError(null);
    try {
      const r = await api.post<Respuesta>('/salon/sin-cita', {
        ...(elegida ? { clientId: elegida.id } : { clientName: nombre.trim(), clientPhone: telefono.trim() }),
        serviceIds: servicios.map((s) => s.id), staffId: personaValida || null, ahora, ...(donde ? { locationId: donde } : {}),
      });
      if (conSala) void loadSala();
      if (ahora) {
        void loadOpenFolios();
        showToast(`${r.nombre} está en atención`, tieneModulo('caja') ? 'Quedó en la Agenda y su comanda ya está abierta en Caja.' : 'Quedó en la Agenda.', 'success');
      } else showToast(`Turno ${r.turno?.code ?? ''}`, `${r.nombre} está en la fila de la Sala.`, 'success');
      onCerrar();
    } catch (e) {
      setError((e as Error)?.message || 'No se pudo guardar. Inténtalo de nuevo.');
    } finally { setEnviando(null); }
  };

  return (
    <IOSModal id="hoja-sin-cita" isOpen={abierto} onClose={onCerrar} title="Atender sin cita" subtitle="Llegó sin avisar: quién es y a qué viene">
      <form onSubmit={(e) => { e.preventDefault(); void enviar(true); }} className="space-y-3 text-xs">
        {sedes.length > 1 && (
          <div>
            <span className={ETIQUETA}>¿En qué sede está?</span>
            <SelectorSede sedes={sedes} value={donde} onChange={setSede} className="py-2.5 px-3" />
          </div>
        )}

        {elegida ? (
          <div>
            <span className={ETIQUETA}>Clienta</span>
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700">
              <FotoClienta foto={elegida.avatar} nombre={elegida.name} className="w-11 h-11 text-sm" />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[0.875rem] text-slate-900 dark:text-white truncate">{elegida.name}</div>
                <div className="text-slate-500 dark:text-neutral-400 truncate">{elegida.phone || 'Sin teléfono'} · {elegida.totalVisits} {elegida.totalVisits === 1 ? 'visita' : 'visitas'}</div>
                <SedesDeClienta sedes={elegida.sedes} className="mt-0.5" />
              </div>
              <button type="button" onClick={() => { setClientId(''); setNombre(''); }} className="shrink-0 font-bold text-[var(--primary)] cursor-pointer">Cambiar</button>
            </div>
            {elegida.medicalOrAllergyNotes && (
              <p className="mt-1.5 px-3 py-2 rounded-xl flex items-start gap-1.5 bg-amber-50 dark:bg-amber-950/30 text-[0.75rem] font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {elegida.medicalOrAllergyNotes}
              </p>
            )}
          </div>
        ) : (
          <div>
            <label htmlFor="sin-cita-nombre" className={ETIQUETA}>Clienta *</label>
            <input id="sin-cita-nombre" type="text" autoComplete="off" placeholder="Escribe su nombre o teléfono" value={nombre} onChange={(e) => setNombre(e.target.value)} className={CAMPO} />
            {parecidas.length > 0 && (
              <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {parecidas.map((c) => (
                  <button key={c.id} type="button" onClick={() => setClientId(c.id)}
                    className="flex items-center gap-2.5 p-2 rounded-xl text-left bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 hover:border-[var(--primary)] transition cursor-pointer">
                    <FotoClienta foto={c.avatar} nombre={c.name} className="w-10 h-10 text-sm" />
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-slate-900 dark:text-white truncate">{c.name}</span>
                      <span className="block text-slate-500 dark:text-neutral-400 truncate">{c.phone || 'Sin teléfono'} · {c.totalVisits} {c.totalVisits === 1 ? 'visita' : 'visitas'}</span>
                      <SedesDeClienta sedes={c.sedes} className="mt-0.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}
            {texto.length > 1 && !parecidas.length && (
              <div className="mt-2">
                <label htmlFor="sin-cita-telefono" className={ETIQUETA}>Teléfono</label>
                <input id="sin-cita-telefono" type="tel" placeholder="809 555 1234" value={telefono} onChange={(e) => setTelefono(e.target.value)} className={CAMPO} />
                <p className="mt-1 text-[0.6875rem] text-slate-500 dark:text-neutral-400">No está en tus clientas: se le abre ficha. Con su teléfono, Lalan puede escribirle para que vuelva.</p>
              </div>
            )}
          </div>
        )}

        <div>
          <label htmlFor="sin-cita-servicio" className={ETIQUETA}>¿A qué viene? *</label>
          {servicios.length > 0 && (
            <div className="mb-1.5 space-y-1.5">
              {servicios.map((s) => (
                <div key={s.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/30">
                  <span className="flex-1 min-w-0 font-semibold text-slate-900 dark:text-white truncate">{s.name}</span>
                  <span className="shrink-0 text-slate-500 dark:text-neutral-400 tabular-nums">{dinero(s.price, s.currencyCode)} · {s.durationMinutes} min</span>
                  <button type="button" onClick={() => setElegidos((x) => x.filter((id) => id !== s.id))} aria-label={`Quitar ${s.name}`}
                    className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer"><X className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}
          {servicios.length < SERVICIOS_POR_VISITA && (
            <select id="sin-cita-servicio" value="" onChange={(e) => { const id = e.target.value; if (id) setElegidos((x) => [...x, id]); }} className={CAMPO}>
              <option value="">{servicios.length ? '+ Agregar otro servicio' : 'Elige el servicio'}</option>
              {deLaSede.filter((s) => !elegidos.includes(s.id)).map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({dinero(s.price, s.currencyCode)} · {s.durationMinutes} min)</option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label htmlFor="sin-cita-persona" className={ETIQUETA}>¿Con quién?</label>
          <select id="sin-cita-persona" value={personaValida} onChange={(e) => setStaffId(e.target.value)} className={CAMPO}>
            <option value="">Por asignar</option>
            {equipo.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}{e.role ? ` (${e.role})` : ''}{ocupadas.has(e.id) ? ` — con ${ocupadas.get(e.id)}` : conSala ? ' — libre' : ''}
              </option>
            ))}
          </select>
        </div>

        {error && <p role="alert" className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[0.8125rem] font-semibold text-rose-700 dark:text-rose-300">{error}</p>}

        <div className={`grid gap-2 pt-1 ${conSala ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {conSala && (
            <button type="button" disabled={!listo || !!enviando} onClick={() => void enviar(false)}
              className="py-3 rounded-xl border border-[var(--primary)]/40 text-[var(--primary)] font-bold text-sm flex items-center justify-center gap-1.5 ios-touch cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              {enviando === 'turno' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ticket className="w-4 h-4" />} Darle turno
            </button>
          )}
          <button type="submit" disabled={!listo || !!enviando}
            className="py-3 rounded-xl bg-gradient-to-r from-[var(--primary)] to-rose-500 text-white font-bold text-sm shadow-md flex items-center justify-center gap-1.5 ios-touch cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            {enviando === 'ya' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Armchair className="w-4 h-4" />} Se sienta ya
          </button>
        </div>
      </form>
    </IOSModal>
  );
};
