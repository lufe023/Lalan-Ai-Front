import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, BellRing, CalendarCheck, Check, Footprints, Loader2, RefreshCw, ShieldCheck, Ticket, UserPlus } from 'lucide-react';
import { publicRequest, ErrorPublico } from '../services/api';
import { idDelAparato } from '../utils/aparato';
import { BotonAtras } from '../components/ui/BotonAtras';

/**
 * Lo que ve la clienta al escanear «Registra tu turno» en la pantalla del
 * salón: dice si tiene cita o viene sin ella, deja su número y recibe su
 * turno. Después esta misma página le dice cuántas van delante y le avisa
 * cuando la llaman.
 *
 * El código del QR cambia cada pocos minutos; al entrar se cambia por un pase
 * que da tiempo a escribir. Cada teléfono puede tener su turno y uno más para
 * quien la acompaña. La página nunca muestra datos de una ficha: el número lo
 * pudo escribir cualquiera.
 */

type Situacion = 'waiting' | 'called' | 'serving' | 'done' | 'cancelled' | 'no_show';
interface MiTurno { recibo: string; nombre: string | null; turno: string; situacion: Situacion; antes: number; destino: string | null; llamadaEn: string | null; salon: string; sede: string }
interface Servicio { id: string; nombre: string; categoria: string; minutos: number; precio: string | null }
interface Especialista { id: string; nombre: string; categorias: string[]; enEspera: number }
interface Entrada {
  turnos: MiTurno[];
  /** Ya tiene el suyo: el próximo sería para quien la acompaña */
  otraPersona: boolean;
  pase?: string; salon?: string; sede?: string;
  categorias?: { id: string; nombre: string }[]; servicios?: Servicio[]; especialistas?: Especialista[];
}
type Resultado = { estado: 'listo'; turnos: MiTurno[] } | { estado: 'sin_cita' } | { estado: 'ya_estaba' };
type Paso = 'inicio' | 'con_cita' | 'sin_cita' | 'ya_estaba' | 'turnos';

const CLAVE_RECIBOS = 'lalan_turno_recibos';
/** Cada cuánto pregunta cómo va: todo el salón sale por el mismo wifi */
const REFRESCO_MS = 12_000;
const SERVICIOS_POR_TURNO = 6;
const VIVOS: Situacion[] = ['waiting', 'called', 'serving'];

const leerRecibos = (): string[] => {
  try { const x = JSON.parse(localStorage.getItem(CLAVE_RECIBOS) ?? '[]'); return Array.isArray(x) ? x.map(String) : []; } catch { return []; }
};
const guardarRecibos = (t: MiTurno[]) => {
  try { localStorage.setItem(CLAVE_RECIBOS, JSON.stringify(t.map((x) => x.recibo))); } catch { /* modo privado */ }
};

const CAMPO = 'w-full px-4 py-3 rounded-xl bg-neutral-900 border border-white/15 focus:border-[var(--primary)] text-base text-white placeholder:text-white/35 outline-none transition';
const PRINCIPAL = 'w-full py-3.5 rounded-xl bg-[var(--primary)] text-white text-base font-bold flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

export const TurnoQrScreen: React.FC<{ codigo: string }> = ({ codigo }) => {
  const aparato = useMemo(idDelAparato, []);
  const [entrada, setEntrada] = useState<Entrada | null>(null);
  const [turnos, setTurnos] = useState<MiTurno[]>([]);
  const [paso, setPaso] = useState<Paso>('inicio');
  const [cargando, setCargando] = useState(true);
  /** El código ya cambió o el salón apagó el QR: solo queda escanear otra vez */
  const [vencido, setVencido] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const [telefono, setTelefono] = useState('');
  const [nombre, setNombre] = useState('');
  const [servicioIds, setServicioIds] = useState<string[]>([]);
  const [especialistaId, setEspecialistaId] = useState('');
  /** Este formulario es para quien la acompaña */
  const [paraOtra, setParaOtra] = useState(false);

  const usarTurnos = useCallback((t: MiTurno[]) => { setTurnos(t); guardarRecibos(t); }, []);

  const entrar = useCallback(async () => {
    setCargando(true); setVencido(null); setError(null);
    try {
      const e = await publicRequest<Entrada>('/public/turno/entrar', { method: 'POST', body: { codigo, aparato } });
      setEntrada(e);
      if (e.turnos.length) { usarTurnos(e.turnos); setPaso('turnos'); } else setPaso('inicio');
    } catch (err) {
      // Volvió a abrir la página con el código de antes: su turno sigue ahí
      const recibos = leerRecibos();
      const suyos = recibos.length
        ? await publicRequest<{ turnos: MiTurno[] }>('/public/turno/ver', { method: 'POST', body: { recibos } }).then((r) => r.turnos.filter((t) => VIVOS.includes(t.situacion))).catch(() => [])
        : [];
      if (suyos.length) { setEntrada(null); usarTurnos(suyos); setPaso('turnos'); }
      else setVencido((err as Error)?.message || 'No se pudo conectar con el salón.');
    } finally { setCargando(false); }
  }, [codigo, aparato, usarTurnos]);
  useEffect(() => { void entrar(); }, [entrar]);

  // ── Seguir el turno ────────────────────────────────────────────────
  const vivos = turnos.filter((t) => VIVOS.includes(t.situacion));
  const siguiendo = paso === 'turnos' && vivos.length > 0;
  const turnosRef = useRef(turnos);
  turnosRef.current = turnos;
  useEffect(() => {
    if (!siguiendo) return;
    const mirar = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await publicRequest<{ turnos: MiTurno[] }>('/public/turno/ver', { method: 'POST', body: { recibos: turnosRef.current.map((t) => t.recibo) } });
        setTurnos(r.turnos);
      } catch { /* un corte de red: se intenta en la próxima vuelta */ }
    };
    const id = window.setInterval(() => { void mirar(); }, REFRESCO_MS);
    const alVolver = () => { void mirar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [siguiendo]);

  // La llamaron: el teléfono vibra (cada vez que la vuelven a llamar, también)
  const llamadas = turnos.filter((t) => t.situacion === 'called').map((t) => `${t.turno}:${t.llamadaEn}`).join('|');
  useEffect(() => {
    if (!llamadas) return;
    try { navigator.vibrate?.([300, 150, 300, 150, 500]); } catch { /* el iPhone no vibra desde la web */ }
  }, [llamadas]);

  // La pantalla no se apaga mientras espera, donde el teléfono lo permite
  useEffect(() => {
    if (!siguiendo) return;
    let seguro: { release: () => Promise<void> } | null = null;
    const pedir = () => { if (document.visibilityState === 'visible') void (navigator as any).wakeLock?.request('screen').then((s: any) => { seguro = s; }).catch(() => undefined); };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => { document.removeEventListener('visibilitychange', pedir); void seguro?.release().catch(() => undefined); };
  }, [siguiendo]);

  // ── Tomar el turno ─────────────────────────────────────────────────
  const servicios = entrada?.servicios ?? [];
  const elegidos = servicioIds.map((id) => servicios.find((s) => s.id === id)).filter((s): s is Servicio => !!s);
  const quienes = useMemo(() => {
    const cat = elegidos[0]?.categoria;
    return (entrada?.especialistas ?? []).filter((e) => !cat || !e.categorias?.length || e.categorias.includes(cat));
  }, [entrada, elegidos[0]?.categoria]); // eslint-disable-line react-hooks/exhaustive-deps

  const digitos = telefono.replace(/\D/g, '');
  const conCita = paso === 'con_cita';
  const telefonoBien = digitos.length >= 10 || (paraOtra && !conCita && !digitos);
  const listo = telefonoBien && (conCita || (nombre.trim().length > 1 && elegidos.length > 0));

  const tomar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listo || enviando || !entrada?.pase) return;
    setEnviando(true); setError(null);
    try {
      const r = await publicRequest<Resultado>('/public/turno/tomar', {
        method: 'POST',
        body: {
          pase: entrada.pase, aparato, telefono, conCita, paraOtra,
          ...(conCita ? {} : { nombre: nombre.trim(), servicioIds: elegidos.map((s) => s.id), especialistaId: especialistaId || null }),
        },
      });
      if (r.estado === 'listo') { usarTurnos(r.turnos); setEntrada((x) => (x ? { ...x, otraPersona: r.turnos.length === 1 } : x)); setPaso('turnos'); }
      else if (r.estado === 'ya_estaba') setPaso('ya_estaba');
      else setError('No vemos una cita para hoy con ese número. Revísalo, o vuelve atrás y elige «Vengo sin cita».');
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof ErrorPublico && err.status === 410) setVencido(err.message);
      else setError((err as Error)?.message || 'No se pudo tomar el turno. Inténtalo de nuevo.');
    } finally { setEnviando(false); }
  };

  const empezar = (otra: boolean) => { setParaOtra(otra); setTelefono(''); setNombre(''); setServicioIds([]); setEspecialistaId(''); setError(null); setPaso('inicio'); };

  // ── Pantallas completas ────────────────────────────────────────────
  if (cargando) {
    return (
      <Centro icono={<Loader2 className="w-6 h-6 animate-spin" />} titulo="Conectando con el salón" texto="Preparando tu turno…" />
    );
  }
  if (vencido) {
    return (
      <Centro tono="aviso" icono={<AlertCircle className="w-6 h-6" />} titulo="Escanea el código de nuevo" texto={vencido}>
        {turnos.some((t) => VIVOS.includes(t.situacion)) && (
          <button type="button" onClick={() => { setVencido(null); setPaso('turnos'); setEntrada(null); }} className="mt-5 px-5 py-3 rounded-xl bg-white/10 text-sm font-bold cursor-pointer">Volver a mi turno</button>
        )}
      </Centro>
    );
  }

  const salon = entrada?.salon ?? turnos[0]?.salon ?? '';
  const sede = entrada?.sede ?? turnos[0]?.sede ?? '';

  return (
    <div className="min-h-screen w-full bg-neutral-950 text-white flex flex-col antialiased">
      <header className="border-b border-white/10 bg-neutral-900/70 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-lg mx-auto px-4 py-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/20 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0"><Ticket className="w-5 h-5" /></div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold leading-tight truncate">{salon}</h1>
            <p className="text-xs text-white/60 leading-tight truncate">{sede} · Registra tu turno</p>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={paso} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
            {paso === 'inicio' && (
              <div className="space-y-4">
                {paraOtra && <BotonAtras onVolver={() => setPaso('turnos')} />}
                <div>
                  <h2 className="text-2xl font-extrabold">{paraOtra ? '¿Y la otra persona?' : '¡Bienvenida!'}</h2>
                  <p className="text-sm text-white/60 mt-1">{paraOtra ? 'Desde tu teléfono puedes pedir un turno más, para quien viene contigo.' : 'Toma tu turno aquí y te avisamos cuando te toque.'}</p>
                </div>
                <Opcion icono={<Footprints className="w-6 h-6" />} titulo={paraOtra ? 'Viene sin cita' : 'Vengo sin cita'} texto="Dinos el servicio y entra en la fila" onClick={() => { setError(null); setPaso('sin_cita'); }} />
                <Opcion icono={<CalendarCheck className="w-6 h-6" />} titulo={paraOtra ? 'Tiene cita' : 'Tengo cita'} texto="Avísale al salón que ya llegaste" onClick={() => { setError(null); setPaso('con_cita'); }} />
              </div>
            )}

            {(paso === 'con_cita' || paso === 'sin_cita') && (
              <form onSubmit={(e) => void tomar(e)} className="space-y-5">
                <BotonAtras onVolver={() => { setError(null); setPaso('inicio'); }} />
                <h2 className="text-2xl font-extrabold">{conCita ? (paraOtra ? 'Su cita de hoy' : 'Tu cita de hoy') : (paraOtra ? 'Su turno' : 'Tu turno')}</h2>

                {!conCita && (
                  <div>
                    <label htmlFor="turno-nombre" className="block text-sm font-semibold mb-1.5">{paraOtra ? 'Su nombre' : 'Tu nombre'}</label>
                    <input id="turno-nombre" type="text" autoComplete={paraOtra ? 'off' : 'name'} maxLength={80} placeholder="Nombre y apellido" value={nombre} onChange={(e) => setNombre(e.target.value)} className={CAMPO} />
                  </div>
                )}
                <div>
                  <label htmlFor="turno-telefono" className="block text-sm font-semibold mb-1.5">
                    {paraOtra ? 'Su número de WhatsApp' : 'Tu número de WhatsApp'}{paraOtra && !conCita && <span className="font-normal text-white/60"> (si tiene)</span>}
                  </label>
                  <input id="turno-telefono" type="tel" inputMode="tel" autoComplete={paraOtra ? 'off' : 'tel'} maxLength={20} placeholder="809 555 1234" value={telefono} onChange={(e) => setTelefono(e.target.value)} className={CAMPO} />
                  {conCita && <p className="text-xs text-white/60 mt-1.5">El mismo con el que se hizo la cita.</p>}
                </div>

                {!conCita && (
                  <fieldset>
                    <legend className="text-sm font-semibold mb-1.5">{paraOtra ? '¿Qué se quiere hacer?' : '¿Qué te quieres hacer?'}</legend>
                    <div className="space-y-4">
                      {(entrada?.categorias ?? []).map((c) => (
                        <div key={c.id}>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mb-1.5">{c.nombre}</p>
                          <div className="space-y-1.5">
                            {servicios.filter((s) => s.categoria === c.id).map((s) => {
                              const puesto = servicioIds.includes(s.id);
                              return (
                                <button key={s.id} type="button" aria-pressed={puesto} disabled={!puesto && servicioIds.length >= SERVICIOS_POR_TURNO}
                                  onClick={() => { setServicioIds((x) => (puesto ? x.filter((id) => id !== s.id) : [...x, s.id])); setEspecialistaId(''); }}
                                  className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer disabled:opacity-40 ${puesto ? 'bg-[var(--primary)]/15 border-[var(--primary)]' : 'bg-neutral-900/80 border-white/10'}`}>
                                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${puesto ? 'bg-[var(--primary)] border-[var(--primary)]' : 'border-white/30'}`}>{puesto && <Check className="w-3.5 h-3.5" />}</span>
                                  <span className="flex-1 min-w-0 text-sm font-semibold">{s.nombre}</span>
                                  <span className="text-xs text-white/60 text-right shrink-0 tabular-nums">{s.precio && <span className="block font-bold text-white/80">{s.precio}</span>}{s.minutos} min</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </fieldset>
                )}

                {!conCita && elegidos.length > 0 && quienes.length > 0 && (
                  <div>
                    <label htmlFor="turno-persona" className="block text-sm font-semibold mb-1.5">¿Con quién?</label>
                    <select id="turno-persona" value={especialistaId} onChange={(e) => setEspecialistaId(e.target.value)} className={CAMPO}>
                      <option value="">La que esté libre primero</option>
                      {quienes.map((q) => <option key={q.id} value={q.id}>{q.nombre}{q.enEspera ? ` (${q.enEspera} antes)` : ' (libre)'}</option>)}
                    </select>
                  </div>
                )}

                {error && <p role="alert" className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-sm flex items-start gap-2.5"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}</p>}
                <button type="submit" disabled={!listo || enviando} className={PRINCIPAL}>
                  {enviando ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Ticket className="w-5 h-5" />} {conCita ? (paraOtra ? 'Avisar que llegó' : 'Avisar que llegué') : (paraOtra ? 'Tomar su turno' : 'Tomar mi turno')}
                </button>
              </form>
            )}

            {paso === 'ya_estaba' && (
              <div className="text-center py-10 space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center"><Check className="w-7 h-7" /></div>
                <h2 className="text-xl font-extrabold">Ya está en la lista</h2>
                <p className="text-sm text-white/60 max-w-xs mx-auto">Ese número ya tiene su turno de hoy. Mira la pantalla del salón, o pregunta en recepción cuál es.</p>
                {turnos.length > 0 && <button type="button" onClick={() => setPaso('turnos')} className="px-5 py-3 rounded-xl bg-white/10 text-sm font-bold cursor-pointer">Volver a mi turno</button>}
              </div>
            )}

            {paso === 'turnos' && (
              <div className="space-y-4">
                {turnos.map((t, i) => <TarjetaDeTurno key={t.recibo.slice(0, 36)} t={t} varias={turnos.length > 1} suya={i === 0} />)}
                {vivos.some((t) => t.situacion === 'waiting') && <p className="text-sm text-white/60 text-center">Deja esta página abierta: aquí te avisamos. También sale en la pantalla del salón.</p>}
                {vivos.length === 1 && turnos.length === 1 && entrada?.otraPersona && entrada.pase && (
                  <button type="button" onClick={() => empezar(true)} className="w-full min-h-[52px] rounded-xl border border-white/15 text-sm font-bold flex items-center justify-center gap-2 hover:bg-white/5 transition cursor-pointer">
                    <UserPlus className="w-4 h-4" /> Pedir turno para otra persona
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-white/10 text-xs text-white/60 px-4 py-4 flex items-center justify-center gap-1.5 text-center">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Tu número solo lo ve el salón
      </footer>
    </div>
  );
};

const Centro: React.FC<{ icono: React.ReactNode; titulo: string; texto: string; tono?: 'aviso'; children?: React.ReactNode }> = ({ icono, titulo, texto, tono, children }) => (
  <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center">
    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${tono ? 'bg-amber-500/20 text-amber-400' : 'bg-[var(--primary)]/20 text-[var(--primary)]'}`}>{icono}</div>
    <h2 className="text-lg font-bold">{titulo}</h2>
    <p className="text-sm text-white/60 mt-1 max-w-xs">{texto}</p>
    {children}
  </div>
);

const Opcion: React.FC<{ icono: React.ReactNode; titulo: string; texto: string; onClick: () => void }> = ({ icono, titulo, texto, onClick }) => (
  <button type="button" onClick={onClick} className="w-full p-5 rounded-2xl bg-neutral-900 border border-white/10 hover:border-[var(--primary)]/60 active:scale-[0.99] flex items-center gap-4 text-left transition cursor-pointer">
    <span className="w-12 h-12 rounded-xl bg-[var(--primary)]/20 text-[var(--primary)] flex items-center justify-center shrink-0">{icono}</span>
    <span className="min-w-0"><span className="block text-lg font-bold">{titulo}</span><span className="block text-sm text-white/60">{texto}</span></span>
  </button>
);

/** Su turno en grande: cuántas van delante, o que ya la llaman */
const TarjetaDeTurno: React.FC<{ t: MiTurno; varias: boolean; suya: boolean }> = ({ t, varias, suya }) => {
  const llamada = t.situacion === 'called';
  const mensaje = llamada ? (t.destino ? `Pasa con ${t.destino}` : 'Ya puedes pasar')
    : t.situacion === 'serving' ? 'En atención. ¡Disfruta!'
    : t.situacion === 'done' ? '¡Gracias por venir!'
    : t.situacion === 'waiting' ? (t.antes === 0 ? (suya ? 'Eres la próxima' : 'Es la próxima') : t.antes === 1 ? 'Hay 1 persona antes' : `Hay ${t.antes} personas antes`)
    : 'Este turno se cerró. Si sigues aquí, avisa en recepción.';
  return (
    <motion.section layout role="status" className={`p-6 rounded-3xl border text-center ${llamada ? 'bg-[var(--primary)] border-transparent' : 'bg-neutral-900 border-white/10'}`}>
      <p className={`text-sm font-semibold ${llamada ? 'text-white' : 'text-white/60'}`}>
        {llamada && <BellRing className="w-4 h-4 inline mr-1.5 -mt-0.5 animate-bounce" />}
        {llamada ? '¡Es tu turno!' : varias ? (t.nombre ? `Turno de ${t.nombre}` : suya ? 'Tu turno' : 'El otro turno') : 'Tu turno'}
      </p>
      <p className="text-7xl font-black tabular-nums tracking-tight my-2">{t.turno}</p>
      {llamada && varias && t.nombre && <p className="text-base font-bold">{t.nombre}</p>}
      <p className={`text-lg font-bold ${llamada || t.situacion === 'waiting' ? '' : 'text-white/70'}`}>{mensaje}</p>
    </motion.section>
  );
};
