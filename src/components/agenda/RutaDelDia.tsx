import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Car, Check, ChevronLeft, ChevronRight, Clock, Home, Loader2, MapPin, MessageCircle, Navigation, Pencil, Plus, Route, Send, Timer, User, Users } from 'lucide-react';
import { IOSModal } from '../ui/IOSModal';
import { CampoNumero } from '../ui/CampoNumero';
import { duracionCorta, enlaceComoLlegar } from '../../services/domicilio';
import type { CercanasDelDia, ClientaCercana, ComoLeLlega, ImprevistoRuta, ParadaRuta, RutaEspecialista, RutasDelDia, ServicioAgregado } from '../../types';

/** Lo que pasa en la calle: va tarde, la clienta pide otro servicio, y el aviso que manda Lalan */
export interface AccionesImprevisto {
  voyTarde: (citaId: string, minutos: number) => Promise<ImprevistoRuta>;
  agregarServicio: (citaId: string, serviceId: string) => Promise<ServicioAgregado>;
  avisar: (citaId: string, texto: string) => Promise<unknown>;
  /** Los servicios que se pueden agregar (la especialista: los suyos) */
  servicios: { id: string; nombre: string; minutos: number }[];
  /** false = sin «Voy tarde» (la especialista sin ese permiso) */
  puedeTarde?: boolean;
}

const TARDE_MIN = [10, 20, 30, 45, 60];

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' });
const otroDia = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const diaBonito = (fecha: string) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * «Mi ruta del día» de una sede a domicilio: por especialista, en qué orden
 * va de casa en casa, cuánto maneja entre una y otra, a qué hora sale y
 * vuelve, y dónde no le da el tiempo. La dueña decide: aquí ve todo y, si hay
 * un tapón, pone a mano el camino de un tramo. Lo ven la dueña (Agenda) y la
 * especialista (su propia ruta).
 */
export const RutaDelDia: React.FC<{
  abierta: boolean;
  onCerrar: () => void;
  fecha: string;
  cargar: (fecha: string) => Promise<RutasDelDia>;
  ponerCamino: (citaId: string, minutos: number | null) => Promise<unknown>;
  /** Abrir la ficha de la clienta (la dueña); sin esto no se enlaza */
  onAbrirClienta?: (clientId: string) => void;
  /** Ir a Ajustes a cambiar la holgura y los topes (la dueña) */
  onAjustes?: () => void;
  /** La especialista mira solo la suya */
  propia?: boolean;
  /** «Voy tarde» y «Agregar servicio» en cada casa */
  imprevistos?: AccionesImprevisto;
  /** La dueña: clientas que viven cerca de la ruta y no tienen cita */
  cercanas?: { cargar: (fecha: string) => Promise<CercanasDelDia>; escribir: (clientId: string, texto: string) => Promise<unknown> };
}> = ({ abierta, onCerrar, fecha: inicial, cargar, ponerCamino, onAbrirClienta, onAjustes, propia = false, imprevistos, cercanas }) => {
  const [fecha, setFecha] = useState(inicial);
  const [datos, setDatos] = useState<RutasDelDia | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (abierta) setFecha(inicial); }, [abierta, inicial]);

  const leer = useCallback(async () => {
    setCargando(true);
    setError('');
    try { setDatos(await cargar(fecha)); } catch (e: any) { setError(e?.message ?? 'No se pudo leer la ruta.'); } finally { setCargando(false); }
  }, [cargar, fecha]);
  useEffect(() => { if (abierta) void leer(); }, [abierta, leer]);

  const topes = datos ? [
    datos.colchonMin ? `${datos.colchonMin} min de holgura` : 'sin holgura',
    datos.maxVisitasDia ? `hasta ${datos.maxVisitasDia} visitas` : null,
    datos.maxKmDia ? `hasta ${datos.maxKmDia} km` : null,
  ].filter(Boolean).join(' · ') : '';

  return (
    <IOSModal isOpen={abierta} onClose={onCerrar} title={propia ? 'Mi ruta del día' : 'Ruta del día'} subtitle={datos?.sede || 'A domicilio'}>
      <div className="space-y-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => setFecha(f => otroDia(f, -1))} aria-label="Día anterior" className="p-2 rounded-xl bg-slate-100 dark:bg-neutral-800 ios-touch cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
          <p className="text-[0.9375rem] font-bold text-slate-900 dark:text-white first-letter:uppercase text-center">{diaBonito(fecha)}</p>
          <button type="button" onClick={() => setFecha(f => otroDia(f, 1))} aria-label="Día siguiente" className="p-2 rounded-xl bg-slate-100 dark:bg-neutral-800 ios-touch cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
        </div>

        {topes && (
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 text-center">
            Tus reglas: {topes}{onAjustes && <> · <button type="button" onClick={onAjustes} className="font-bold text-[var(--primary)] cursor-pointer">Cambiar</button></>}
          </p>
        )}

        {cargando && !datos && <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>}
        {error && <p className="p-3 rounded-2xl bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[0.8125rem] font-semibold" role="alert">{error}</p>}
        {datos && !datos.rutas.length && !cargando && (
          <div className="py-10 text-center">
            <Car className="w-8 h-8 mx-auto text-slate-300" />
            <p className="mt-2 text-[0.875rem] font-semibold text-slate-600 dark:text-neutral-300">No hay visitas a domicilio este día.</p>
          </div>
        )}
        {datos?.rutas.map(r => (
          <TarjetaRuta key={r.staffId ?? 'sin'} ruta={r} propia={propia} onAbrirClienta={onAbrirClienta}
            ponerCamino={async (id, m) => { await ponerCamino(id, m); await leer(); }}
            imprevistos={imprevistos} onCambio={leer} />
        ))}
        {cercanas && datos?.rutas.length ? <Cercanas fecha={fecha} acciones={cercanas} onAbrirClienta={onAbrirClienta} /> : null}
        {datos?.rutas.length ? (
          <p className="text-[0.6875rem] text-slate-400 text-center leading-snug">
            Km y minutos aproximados, sin tráfico: la línea recta por 1.4. Si un tramo tarda más (un tapón), toca sus minutos y ponlos a mano.
          </p>
        ) : null}
      </div>
    </IOSModal>
  );
};

function TarjetaRuta({ ruta, propia, ponerCamino, onAbrirClienta, imprevistos, onCambio }: {
  ruta: RutaEspecialista; propia: boolean;
  ponerCamino: (citaId: string, minutos: number | null) => Promise<void>;
  onAbrirClienta?: (clientId: string) => void;
  imprevistos?: AccionesImprevisto;
  onCambio: () => Promise<void>;
}) {
  const malo = ruta.avisos.length > 0;
  return (
    <section className="rounded-3xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
      <div className="p-4 space-y-3">
        {!propia && (
          <p className="flex items-center gap-1.5 text-[0.875rem] font-bold text-slate-900 dark:text-white"><User className="w-4 h-4 text-slate-400" /> {ruta.especialista}</p>
        )}
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { k: 'Visitas', v: String(ruta.visitas) },
            { k: 'Km', v: `~${ruta.kmTotal}` },
            { k: 'Manejando', v: duracionCorta(ruta.minutosManejo) },
          ].map(x => (
            <div key={x.k} className="py-2 rounded-2xl bg-slate-50 dark:bg-neutral-800">
              <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">{x.k}</span>
              <span className="block text-[1rem] font-bold tabular-nums text-slate-900 dark:text-white">{x.v}</span>
            </div>
          ))}
        </div>
        {ruta.salirA && (
          <p className="flex items-center gap-1.5 text-[0.8125rem] text-slate-700 dark:text-neutral-200">
            <Clock className="w-4 h-4 text-sky-600" /> Sale a las <b>{hora(ruta.salirA)}</b>{ruta.vuelta && <> · vuelve ~<b>{hora(ruta.vuelta.llegaA)}</b></>}
          </p>
        )}
        {malo && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-1" role="alert">
            {ruta.avisos.map((a, i) => (
              <p key={i} className="flex gap-1.5 text-[0.75rem] font-semibold text-rose-700 dark:text-rose-300"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{a}</p>
            ))}
          </div>
        )}
        {ruta.mapa && (
          <a href={ruta.mapa} target="_blank" rel="noreferrer"
            className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-sky-600 text-white text-[0.8125rem] font-bold ios-touch">
            <Route className="w-4 h-4" /> Abrir la ruta en Google Maps
          </a>
        )}
      </div>

      <ol className="border-t border-slate-100 dark:border-neutral-800">
        {ruta.paradas.map((p, i) => (
          <Parada key={p.citaIds[0]} p={p} i={i} ponerCamino={ponerCamino} onAbrirClienta={onAbrirClienta} imprevistos={imprevistos} onCambio={onCambio} />
        ))}
        {ruta.vuelta && (
          <li className="flex items-center gap-2 px-4 py-3 text-[0.75rem] text-slate-500 dark:text-neutral-400 border-t border-slate-100 dark:border-neutral-800">
            <Home className="w-4 h-4" /> Vuelta: {ruta.vuelta.km != null ? `~${ruta.vuelta.km} km, ` : ''}{ruta.vuelta.minutos} min
          </li>
        )}
      </ol>
    </section>
  );
}

function Parada({ p, i, ponerCamino, onAbrirClienta, imprevistos, onCambio }: {
  p: ParadaRuta; i: number;
  ponerCamino: (citaId: string, minutos: number | null) => Promise<void>;
  onAbrirClienta?: (clientId: string) => void;
  imprevistos?: AccionesImprevisto;
  onCambio: () => Promise<void>;
}) {
  const [editando, setEditando] = useState(false);
  const [min, setMin] = useState<number | null>(p.minutosCamino);
  const [guardando, setGuardando] = useState(false);
  const llegar = enlaceComoLlegar({ direccion: p.direccion, lat: p.punto?.lat, lng: p.punto?.lng });
  const guardar = async (m: number | null) => {
    setGuardando(true);
    try { await ponerCamino(p.citaIds[0], m); setEditando(false); } finally { setGuardando(false); }
  };
  const tarde = p.faltanMin > 0;
  return (
    <li className="border-t first:border-t-0 border-slate-100 dark:border-neutral-800">
      {/* El camino hasta esta casa */}
      <div className={`flex items-center gap-2 px-4 py-2 text-[0.75rem] ${tarde ? 'bg-rose-500/5 text-rose-700 dark:text-rose-300' : 'bg-slate-50/70 dark:bg-neutral-800/40 text-slate-500 dark:text-neutral-400'}`}>
        <Car className="w-3.5 h-3.5 shrink-0" />
        {editando ? (
          <form className="flex items-center gap-1.5 flex-1" onSubmit={e => { e.preventDefault(); void guardar(min); }}>
            <CampoNumero valor={min} onCambio={setMin} conMiles={false} decimales={0} autoFocus aria-label="Minutos de camino"
              className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white text-[0.75rem]" />
            <span>min</span>
            <button type="submit" disabled={guardando || min == null} className="ml-auto p-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer disabled:opacity-60" aria-label="Guardar minutos">
              {guardando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            </button>
            {p.caminoManual && <button type="button" onClick={() => void guardar(null)} className="px-1.5 font-bold cursor-pointer">Usar la cuenta</button>}
          </form>
        ) : (
          <>
            <span className="flex-1">
              {i === 0 ? 'Desde la salida' : 'Desde la anterior'}: {p.km != null ? `~${p.km} km, ` : ''}<b>{p.minutosCamino} min</b>{p.caminoManual ? ' (puesto a mano)' : ''}
              {' · '}salir a las {hora(p.salirA)}{tarde ? ` · faltan ${p.faltanMin} min` : ''}
            </span>
            <button type="button" onClick={() => { setMin(p.minutosCamino); setEditando(true); }} aria-label="Poner los minutos de camino a mano" className="p-1 rounded-lg hover:bg-white/70 dark:hover:bg-neutral-700 cursor-pointer">
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
      {/* La casa */}
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="w-7 h-7 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[0.75rem] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.8125rem] font-bold tabular-nums text-slate-900 dark:text-white">{hora(p.inicio)} a {hora(p.fin)}</p>
          {p.clientId && onAbrirClienta
            ? <button type="button" onClick={() => onAbrirClienta(p.clientId!)} className="text-[0.875rem] font-semibold text-[var(--primary)] text-left cursor-pointer">{p.nombre}</button>
            : <p className="text-[0.875rem] font-semibold text-slate-800 dark:text-neutral-100">{p.nombre}</p>}
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{p.servicios.join(' + ')}</p>
          {p.direccion && <p className="mt-0.5 flex items-start gap-1 text-[0.75rem] text-slate-600 dark:text-neutral-300"><MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />{p.direccion}</p>}
        </div>
        {llegar && (
          <a href={llegar} target="_blank" rel="noreferrer" aria-label={`Cómo llegar donde ${p.nombre}`}
            className="p-2 rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300 ios-touch shrink-0"><Navigation className="w-4 h-4" /></a>
        )}
      </div>
      {imprevistos && new Date(p.fin).getTime() > Date.now() && (
        <Imprevistos p={p} acciones={imprevistos} onCambio={onCambio} onAbrirClienta={onAbrirClienta} />
      )}
    </li>
  );
}

/** «Voy tarde» y «Agregar servicio» de una casa, con a quién atrasa y el aviso listo */
function Imprevistos({ p, acciones, onCambio, onAbrirClienta }: {
  p: ParadaRuta; acciones: AccionesImprevisto; onCambio: () => Promise<void>; onAbrirClienta?: (clientId: string) => void;
}) {
  const [modo, setModo] = useState<null | 'tarde' | 'servicio'>(null);
  const [servicio, setServicio] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<{ imp: ImprevistoRuta; agregado?: string } | null>(null);
  const citaId = p.citaIds[0];
  const hacer = async (fn: () => Promise<{ imp: ImprevistoRuta; agregado?: string }>) => {
    setOcupado(true);
    setError('');
    try { setResultado(await fn()); setModo(null); } catch (e: any) { setError(e?.message ?? 'No se pudo.'); } finally { setOcupado(false); }
  };
  const boton = (activo: boolean) => `flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[0.75rem] font-bold ios-touch cursor-pointer ${activo ? 'bg-amber-500 text-white' : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'}`;
  return (
    <div className="px-4 pb-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {acciones.puedeTarde !== false && (
          <button type="button" onClick={() => setModo(m => m === 'tarde' ? null : 'tarde')} className={boton(modo === 'tarde')}><Timer className="w-3.5 h-3.5" /> Voy tarde</button>
        )}
        {acciones.servicios.length > 0 && (
          <button type="button" onClick={() => setModo(m => m === 'servicio' ? null : 'servicio')} className={boton(modo === 'servicio')}><Plus className="w-3.5 h-3.5" /> Agregar servicio</button>
        )}
      </div>
      {modo === 'tarde' && (
        <div className="p-3 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2">
          <p className="text-[0.75rem] font-semibold text-slate-700 dark:text-neutral-200">¿Cuánto tarde llega donde {p.nombre}?</p>
          <div className="flex flex-wrap gap-1.5">
            {TARDE_MIN.map(m => (
              <button key={m} type="button" disabled={ocupado} onClick={() => void hacer(async () => ({ imp: await acciones.voyTarde(citaId, m) }))}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.75rem] font-bold tabular-nums cursor-pointer disabled:opacity-60">
                {m} min
              </button>
            ))}
            {ocupado && <Loader2 className="w-4 h-4 animate-spin text-slate-400 self-center" />}
          </div>
        </div>
      )}
      {modo === 'servicio' && (
        <form className="p-3 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2"
          onSubmit={e => {
            e.preventDefault();
            if (!servicio) return;
            void hacer(async () => {
              const r = await acciones.agregarServicio(citaId, servicio);
              await onCambio();
              return { imp: r.imprevisto, agregado: `${r.cita.servicio} agregado a las ${hora(r.cita.inicio)} (${r.cita.minutos} min). Se cobra en Caja con la visita.` };
            });
          }}>
          <label className="block text-[0.75rem] font-semibold text-slate-700 dark:text-neutral-200" htmlFor={`serv-${citaId}`}>¿Qué más quiere {p.nombre}?</label>
          <div className="flex gap-2">
            <select id={`serv-${citaId}`} value={servicio} onChange={e => setServicio(e.target.value)}
              className="flex-1 min-w-0 px-2 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white">
              <option value="">Elige el servicio</option>
              {acciones.servicios.map(s => <option key={s.id} value={s.id}>{s.nombre} · {s.minutos} min</option>)}
            </select>
            <button type="submit" disabled={!servicio || ocupado} className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[0.75rem] font-bold cursor-pointer disabled:opacity-60">
              {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Agregar'}
            </button>
          </div>
          <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Va pegado a su visita, sin otro traslado. Te digo a quién atrasa.</p>
        </form>
      )}
      {error && <p className="text-[0.75rem] font-semibold text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      {resultado && (
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-neutral-800/60 space-y-2">
          {resultado.agregado && <p className="flex gap-1.5 text-[0.75rem] font-semibold text-emerald-700 dark:text-emerald-300"><Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />{resultado.agregado}</p>}
          <p className="text-[0.8125rem] font-bold text-slate-900 dark:text-white">{resultado.imp.titulo}</p>
          {resultado.imp.nota && <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">{resultado.imp.nota}</p>}
          {resultado.imp.afectadas.map(a => (
            <div key={a.citaId} className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 space-y-1.5">
              <p className="text-[0.8125rem] text-slate-800 dark:text-neutral-100">
                {a.clientId && onAbrirClienta
                  ? <button type="button" onClick={() => onAbrirClienta(a.clientId!)} className="font-bold text-[var(--primary)] cursor-pointer">{a.nombre}</button>
                  : <b>{a.nombre}</b>}
                {' '}· su cita {hora(a.inicio)}, llega ~<b>{hora(a.llegaA)}</b> <span className="text-rose-600 dark:text-rose-300 font-semibold">({a.retrasoMin} min tarde)</span>
              </p>
              <p className="text-[0.75rem] italic text-slate-600 dark:text-neutral-300">«{a.texto}»</p>
              <Envio como={a} onLalan={() => acciones.avisar(a.citaId, a.texto)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Mandar el mensaje: Lalan (gratis en las 24 h) o desde el WhatsApp de quien lo toca. Se elige cada vez */
function Envio({ como, onLalan }: { como: ComoLeLlega; onLalan: () => Promise<unknown> }) {
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'enviado'>('listo');
  const [error, setError] = useState('');
  if (estado === 'enviado') return <p className="flex items-center gap-1 text-[0.75rem] font-bold text-emerald-700 dark:text-emerald-300"><Check className="w-3.5 h-3.5" /> Lalan se lo mandó</p>;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1.5">
        {como.lalan && (
          <button type="button" disabled={estado === 'enviando'} className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[0.75rem] font-bold cursor-pointer disabled:opacity-60"
            onClick={async () => {
              setEstado('enviando');
              setError('');
              try { await onLalan(); setEstado('enviado'); } catch (e: any) { setError(e?.message ?? 'No salió.'); setEstado('listo'); }
            }}>
            {estado === 'enviando' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Que Lalan le avise (gratis)
          </button>
        )}
        {como.enlace && (
          <a href={como.enlace} target="_blank" rel="noreferrer" className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[0.75rem] font-bold ios-touch">
            <MessageCircle className="w-3.5 h-3.5" /> Desde mi WhatsApp
          </a>
        )}
      </div>
      {!como.lalan && como.porque && <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">{como.porque}</p>}
      {error && <p className="text-[0.6875rem] font-semibold text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
    </div>
  );
}

const haceCuanto = (iso: string) => {
  const dias = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (dias < 14) return `hace ${dias} días`;
  if (dias < 60) return `hace ${Math.round(dias / 7)} semanas`;
  return `hace ${Math.round(dias / 30)} meses`;
};

/** Ya que va para allá: clientas que viven cerca y no han agendado, con el hueco y el mensaje listo */
function Cercanas({ fecha, acciones, onAbrirClienta }: {
  fecha: string;
  acciones: { cargar: (fecha: string) => Promise<CercanasDelDia>; escribir: (clientId: string, texto: string) => Promise<unknown> };
  onAbrirClienta?: (clientId: string) => void;
}) {
  const [datos, setDatos] = useState<CercanasDelDia | null>(null);
  const [error, setError] = useState('');
  // Quien la usa pasa las acciones en línea: con la referencia no se vuelve a buscar en cada pintada
  const ref = useRef(acciones);
  ref.current = acciones;
  useEffect(() => {
    let vivo = true;
    setDatos(null);
    setError('');
    ref.current.cargar(fecha).then(d => { if (vivo) setDatos(d); }).catch((e: any) => { if (vivo) setError(e?.message ?? 'No pude buscar clientas cerca.'); });
    return () => { vivo = false; };
  }, [fecha]);
  if (error) return <p className="text-[0.75rem] text-rose-700 dark:text-rose-300" role="alert">{error}</p>;
  if (!datos) return null;
  return (
    <section className="rounded-3xl border border-violet-500/20 bg-violet-500/5 p-4 space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-[0.875rem] font-bold text-slate-900 dark:text-white"><Users className="w-4 h-4 text-violet-600" /> Clientas cerca de la ruta</p>
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
          {datos.clientas.length
            ? `Viven a menos de ${datos.radioKm} km de una visita y no tienen cita. Primero las que ya les toca.`
            : `Nadie con dirección guardada vive a menos de ${datos.radioKm} km de estas visitas sin tener cita.`}
        </p>
      </div>
      {datos.clientas.map(c => <TarjetaCercana key={c.clientId} c={c} escribir={acciones.escribir} onAbrirClienta={onAbrirClienta} />)}
    </section>
  );
}

function TarjetaCercana({ c, escribir, onAbrirClienta }: { c: ClientaCercana; escribir: (clientId: string, texto: string) => Promise<unknown>; onAbrirClienta?: (clientId: string) => void }) {
  return (
    <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        {onAbrirClienta
          ? <button type="button" onClick={() => onAbrirClienta(c.clientId)} className="text-[0.875rem] font-bold text-[var(--primary)] text-left cursor-pointer">{c.nombre}</button>
          : <p className="text-[0.875rem] font-bold text-slate-900 dark:text-white">{c.nombre}</p>}
        {c.leToca && <span className="shrink-0 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[0.6875rem] font-bold">Le toca</span>}
      </div>
      <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">
        A ~{c.km} km de {c.cercaDe.nombre} ({c.cercaDe.especialista})
        {c.ultimaVisita ? ` · vino ${haceCuanto(c.ultimaVisita)}` : ' · todavía no ha venido'}
        {c.cadaCuantosDias ? ` · viene cada ${c.cadaCuantosDias} días` : ''}
      </p>
      <p className="flex items-center gap-1 text-[0.75rem] font-semibold text-slate-800 dark:text-neutral-100">
        <Clock className="w-3.5 h-3.5 text-violet-600" /> Hueco a las {hora(c.hueco.inicio)} ({duracionCorta(c.hueco.minutos)}, {c.hueco.cuando === 'antes' ? 'antes' : 'después'} de esa visita)
      </p>
      <p className="text-[0.75rem] italic text-slate-600 dark:text-neutral-300">«{c.texto}»</p>
      <Envio como={c} onLalan={() => escribir(c.clientId, c.texto)} />
    </div>
  );
}
