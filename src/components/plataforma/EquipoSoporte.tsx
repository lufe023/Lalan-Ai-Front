import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { ChevronDown, Crown, History, KeyRound, LifeBuoy, Loader2, Pause, Play, RotateCcw, Search, ShieldCheck, UserPlus, X } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { IOSToggle } from '../ui/IOSToggle';
import { comoPregunta, useConfirmar } from '../ui/ModalConfirmar';
import { ClaveParaCompartir } from './ClaveParaCompartir';

type Perfil = 'soporte' | 'socio';
type Alcance = 'todos' | 'suyos';
interface Miembro {
  id: string; name: string; email: string; active: boolean; createdAt: string;
  perfil: Perfil; permisos: Record<string, boolean>; alcance: Alcance; salones: string[];
}
interface PermisoInfo { clave: string; grupo: string; nombre: string; explicacion: string; todoLalan?: boolean }
interface PerfilInfo { id: Perfil; nombre: string; explicacion: string; alcance: Alcance; permisos: Record<string, boolean> }
interface Catalogo { permisos: PermisoInfo[]; perfiles: PerfilInfo[] }
interface Hecho { id: string; cuando: string; que: string; negocio: { id: string; nombre: string | null } | null; motivo: string | null }

const TARJETA = 'rounded-2xl border border-slate-200 dark:border-neutral-800 p-3';
const CAMPO = 'mt-1 w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-sm font-normal';
const PILDORA = 'px-2 py-0.5 rounded-full text-[0.6875rem] font-bold';
const BOTON = 'text-xs font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 cursor-pointer';
const fecha = (iso: string) => new Date(iso).toLocaleString('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Los salones que atiende quien solo ve los suyos: se buscan por nombre y se quitan con la X */
const SalonesDe: React.FC<{ m: Miembro; nombres: Map<string, string>; onCambio: (ids: string[]) => void }> = ({ m, nombres, onCambio }) => {
  const [q, setQ] = useState('');
  const encontrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return [...nombres].filter(([id, n]) => !m.salones.includes(id) && n.toLowerCase().includes(t)).slice(0, 8);
  }, [q, nombres, m.salones]);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {m.salones.length === 0 && <span className="text-xs text-slate-500">Todavía no atiende ningún salón. Los que cree quedan aquí solos.</span>}
        {m.salones.map((id) => (
          <span key={id} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-[var(--primary)]/10 text-[0.75rem] font-semibold">
            {nombres.get(id) ?? 'Salón'}
            <button type="button" onClick={() => onCambio(m.salones.filter((x) => x !== id))} aria-label={`Quitar ${nombres.get(id) ?? 'el salón'}`} className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"><X className="w-3 h-3" /></button>
          </span>
        ))}
      </div>
      <label className="relative block max-w-sm">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Agregar un salón: escribe su nombre" aria-label="Buscar un salón para asignarle"
          className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]" />
      </label>
      {encontrados.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {encontrados.map(([id, n]) => (
            <button key={id} type="button" onClick={() => { onCambio([...m.salones, id]); setQ(''); }} className="px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-neutral-700 text-[0.75rem] cursor-pointer hover:border-[var(--primary)]">+ {n}</button>
          ))}
        </div>
      )}
    </div>
  );
};

/** Lo que hizo en Plataforma y dentro de los salones, con el salón para abrir su ficha */
const LoQueHizo: React.FC<{ id: string; onAbrirNegocio?: (id: string) => void }> = ({ id, onAbrirNegocio }) => {
  const [hechos, setHechos] = useState<Hecho[] | null>(null);
  const [fallo, setFallo] = useState('');
  useEffect(() => { api.get<Hecho[]>(`/plataforma/soporte/${id}/actividad`).then(setHechos).catch((e) => setFallo((e as Error)?.message || 'No se pudo cargar lo que hizo.')); }, [id]);
  if (fallo) return <p className="text-xs text-rose-600" role="alert">{fallo}</p>;
  if (!hechos) return <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>;
  if (!hechos.length) return <p className="text-xs text-slate-500">Todavía no ha hecho nada.</p>;
  return (
    <ul className="space-y-1 max-h-64 overflow-y-auto">
      {hechos.map((h) => (
        <li key={h.id} className="text-[0.8125rem] flex flex-wrap gap-x-1.5">
          <span className="text-slate-400 tabular-nums">{fecha(h.cuando)}</span>
          <span>{h.que}</span>
          {h.negocio && (onAbrirNegocio
            ? <button type="button" onClick={() => onAbrirNegocio(h.negocio!.id)} className="font-semibold text-[var(--primary)] hover:underline cursor-pointer">{h.negocio.nombre ?? 'su salón'}</button>
            : <b>{h.negocio.nombre ?? 'su salón'}</b>)}
          {h.motivo && <span className="text-slate-500">· «{h.motivo}»</span>}
        </li>
      ))}
    </ul>
  );
};

/**
 * Plataforma → Equipo: las personas del equipo de Lalan (soporte, socios).
 * Cada una con sus interruptores, que solo el super admin enciende; si ve
 * todos los salones o solo los suyos; lo que hizo; y la pausa, que la saca
 * en el momento. Nadie del equipo es super admin.
 */
export const EquipoSoporte: React.FC<{ onAbrirNegocio?: (id: string) => void }> = ({ onAbrirNegocio }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [equipo, setEquipo] = useState<Miembro[] | null>(null);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [supers, setSupers] = useState<{ id: string; name: string; email: string }[]>([]);
  const [nombres, setNombres] = useState<Map<string, string>>(new Map());
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [perfil, setPerfil] = useState<Perfil>('soporte');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [clave, setClave] = useState<{ nombre: string; email: string; clave: string } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [verHecho, setVerHecho] = useState<string | null>(null);
  const [ascender, setAscender] = useState<{ id: string; codigo: string } | null>(null);

  const turnos = useRef<Record<string, number>>({});
  const cargar = useCallback(() => {
    api.get<Miembro[]>('/plataforma/soporte').then(setEquipo).catch((e) => setError(e?.message || 'No se pudo cargar'));
  }, []);
  useEffect(() => {
    cargar();
    api.get<Catalogo>('/plataforma/soporte/permisos').then(setCatalogo).catch(() => undefined);
    api.get<{ id: string; name: string; email: string }[]>('/plataforma/soporte/super-admins').then(setSupers).catch(() => undefined);
    api.get<{ id: string; nombre: string }[]>('/plataforma/negocios/nombres').then((l) => setNombres(new Map(l.map((x) => [x.id, x.nombre])))).catch(() => undefined);
  }, [cargar]);

  const grupos = useMemo(() => {
    const g = new Map<string, PermisoInfo[]>();
    for (const p of catalogo?.permisos ?? []) g.set(p.grupo, [...(g.get(p.grupo) ?? []), p]);
    // Lalan primero: es lo que más se enciende y lo que más se busca
    return [...g].sort(([a], [b]) => (a === 'Lalan' ? -1 : b === 'Lalan' ? 1 : 0));
  }, [catalogo]);
  const perfilInfo = (id: Perfil) => catalogo?.perfiles.find((p) => p.id === id);

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nombre.trim().length < 2 || !correo.includes('@')) { setError('Escribe el nombre y un correo válido.'); return; }
    setGuardando(true); setError('');
    try {
      const r = await api.post<{ usuario: Miembro; claveTemporal: string }>('/plataforma/soporte', { name: nombre.trim(), email: correo.trim(), perfil });
      setClave({ nombre: r.usuario.name, email: r.usuario.email, clave: r.claveTemporal });
      setNombre(''); setCorreo(''); setAbierto(r.usuario.id); cargar();
    } catch (err) {
      setError((err as Error)?.message || 'No se pudo crear');
    } finally {
      setGuardando(false);
    }
  };

  /** Guarda un cambio de una persona y pone lo que devuelve el servidor (ya resuelto) */
  const cambiar = async (m: Miembro, cambios: Record<string, unknown>, aviso?: string) => {
    // Cada cambio lleva su número: una respuesta vieja que llega tarde no pisa la de un cambio más nuevo
    const n = (turnos.current[m.id] ?? 0) + 1;
    turnos.current[m.id] = n;
    // Al momento en pantalla; si falla, vuelve a lo guardado
    setEquipo((l) => l?.map((x) => (x.id === m.id ? { ...x, ...(typeof cambios.active === 'boolean' ? { active: cambios.active } : {}), ...(cambios.perfil ? { perfil: cambios.perfil as Perfil } : {}), ...(cambios.permisos ? { permisos: { ...x.permisos, ...(cambios.permisos as Record<string, boolean>) } } : {}), ...(cambios.alcance ? { alcance: cambios.alcance as Alcance } : {}), ...(cambios.salones ? { salones: cambios.salones as string[] } : {}) } : x)) ?? l);
    try {
      const u = await api.patch<Miembro>(`/plataforma/soporte/${m.id}`, cambios);
      if (turnos.current[m.id] === n) setEquipo((l) => l?.map((x) => (x.id === m.id ? u : x)) ?? l);
      if (aviso) showToast('Listo', aviso, 'success');
    } catch (e) {
      showToast('No se pudo guardar', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning');
      // Solo si no hay otro cambio más nuevo de esta persona en camino (ese pondrá lo suyo)
      if (turnos.current[m.id] === n) cargar();
    }
  };

  const pausar = async (m: Miembro) => {
    if (m.active) {
      if (!(await confirmar({ ...comoPregunta(`¿Pausar a ${m.name}? Se le cierran las sesiones abiertas y el 1 toque. Puedes reactivarla cuando quieras.`, 'Pausar'), tono: 'peligro' }))) return;
      await cambiar(m, { active: false }, `${m.name} quedó en pausa.`);
    } else {
      await cambiar(m, { active: true }, `${m.name} puede volver a entrar.`);
    }
    cargar();
  };
  const nuevaClave = async (m: Miembro) => {
    try {
      const r = await api.post<{ claveTemporal?: string } | string>(`/plataforma/soporte/${m.id}/clave-temporal`, {});
      const c = typeof r === 'string' ? r : r?.claveTemporal;
      if (c) setClave({ nombre: m.name, email: m.email, clave: c });
      else showToast('No se pudo', 'El servidor no devolvió la clave. Inténtalo de nuevo.', 'warning');
    } catch (e) { showToast('No se pudo dar la clave', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'); }
  };
  const deFabrica = async (m: Miembro, p: Perfil) => {
    const info = perfilInfo(p);
    const cambia = p !== m.perfil;
    const pregunta = cambia
      ? `¿Pasar a ${m.name} a ${info?.nombre ?? p}? ${info?.explicacion ?? ''} Le pongo los permisos de fábrica de ${info?.nombre ?? p}${info?.alcance === 'suyos' ? ' y verá solo sus salones' : ''}; lo que le cambiaste a mano se pierde. Después le cambias lo que quieras.`
      : `¿Poner a ${m.name} los permisos de fábrica de ${info?.nombre ?? p}? Lo que le cambiaste a mano se pierde.`;
    if (!(await confirmar(comoPregunta(pregunta, cambia ? `Sí, pasar a ${info?.nombre ?? p}` : 'Sí, poner los de fábrica')))) return;
    await cambiar(m, { perfil: p, deFabrica: true, alcance: info?.alcance }, `${m.name} tiene ahora lo de fábrica de ${info?.nombre ?? p}.`);
  };
  const hacerSuperAdmin = async (m: Miembro) => {
    if (!ascender || ascender.codigo.replace(/\D/g, '').length !== 6) return;
    if (!(await confirmar({ ...comoPregunta(`¿Hacer super admin a ${m.name}? Podrá hacer todo lo que haces tú, también ver el prompt de Lalan y crear otros super admin. Hazlo solo si de verdad hace falta.`, 'Sí, hacerla super admin'), tono: 'peligro' }))) return;
    try {
      await api.post(`/plataforma/soporte/${m.id}/super-admin`, { codigo: ascender.codigo.replace(/\D/g, '') });
      showToast('Listo', `${m.name} ahora es super admin. Tiene que volver a entrar.`, 'success');
      setAscender(null); setAbierto(null); cargar();
      api.get<{ id: string; name: string; email: string }[]>('/plataforma/soporte/super-admins').then(setSupers).catch(() => undefined);
    } catch (e) { showToast('No se pudo', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'); }
  };

  return (<>
    <section className="space-y-4 text-slate-900 dark:text-neutral-100 dark:[color-scheme:dark]">
      <header className="space-y-1">
        <h3 className="text-base font-bold flex items-center gap-2"><LifeBuoy className="w-4 h-4" /> Equipo de Lalan</h3>
        <p className="text-xs text-slate-500 dark:text-neutral-400">Cada persona hace solo lo que le enciendes. Lo que no está en la lista (el prompt de Lalan, planes y precios, el equipo, apagar salones o desconectar números) es solo del super admin.</p>
        {supers.length > 0 && <p className="text-xs flex items-center gap-1.5"><Crown className="w-3.5 h-3.5 text-amber-500" /> Super admin: <b>{supers.map((s) => s.name).join(', ')}</b></p>}
      </header>

      {clave && <ClaveParaCompartir nombre={clave.nombre} email={clave.email} clave={clave.clave} onListo={() => setClave(null)} />}

      <form onSubmit={crear} className={`${TARJETA} grid sm:grid-cols-[1fr_1fr_auto_auto] gap-2 items-end`}>
        <label className="text-[0.75rem] font-bold">Nombre<input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={80} className={CAMPO} /></label>
        <label className="text-[0.75rem] font-bold">Correo<input type="email" value={correo} onChange={e => setCorreo(e.target.value)} maxLength={120} className={CAMPO} /></label>
        <label className="text-[0.75rem] font-bold">Empieza como
          <select value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)} className={CAMPO}>
            {(catalogo?.perfiles ?? [{ id: 'soporte', nombre: 'Soporte' }, { id: 'socio', nombre: 'Socio' }] as PerfilInfo[]).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        <button type="submit" disabled={guardando} className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
          {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />} Agregar
        </button>
        {perfilInfo(perfil) && <p className="sm:col-span-4 text-[0.75rem] text-slate-500">{perfilInfo(perfil)!.explicacion} Después le cambias lo que quieras.</p>}
      </form>
      {error && <p className="text-xs text-rose-600" role="alert">{error}</p>}

      {!equipo ? (error ? null : <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>)
        : equipo.length === 0 ? <p className="text-sm text-slate-500">Todavía no hay nadie en el equipo.</p>
        : (
          <ul className="space-y-2">
            {equipo.map(m => {
              const abiertaEsta = abierto === m.id;
              const encendidos = Object.values(m.permisos).filter(Boolean).length;
              return (
                <li key={m.id} className={`${TARJETA} space-y-3 ${m.active ? '' : 'opacity-70'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setAbierto(abiertaEsta ? null : m.id)} aria-expanded={abiertaEsta} className="basis-full sm:basis-auto sm:flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer">
                      <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${abiertaEsta ? 'rotate-180' : ''}`} />
                      <span className="min-w-0"><b className="block text-sm truncate">{m.name}</b><span className="block text-xs text-slate-500 truncate">{m.email} · {encendidos} {encendidos === 1 ? 'permiso' : 'permisos'} · {m.alcance === 'todos' ? 'todos los salones' : `${m.salones.length} ${m.salones.length === 1 ? 'salón' : 'salones'}`}</span></span>
                    </button>
                    <span className={`${PILDORA} bg-[var(--primary)]/10 text-[var(--primary)]`}>{perfilInfo(m.perfil)?.nombre ?? m.perfil}</span>
                    <span className={`${PILDORA} ${m.active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-neutral-800'}`}>{m.active ? 'Activo' : 'En pausa'}</span>
                    <button type="button" onClick={() => void nuevaClave(m)} className={BOTON}><KeyRound className="w-3.5 h-3.5" /> Clave temporal</button>
                    <button type="button" onClick={() => void pausar(m)} className={BOTON}>{m.active ? <><Pause className="w-3.5 h-3.5" /> Pausar</> : <><Play className="w-3.5 h-3.5" /> Reactivar</>}</button>
                  </div>

                  {abiertaEsta && (
                    <div className="space-y-4 pl-1">
                      <div className="space-y-1.5">
                        <div className="text-[0.75rem] font-bold uppercase tracking-wider text-slate-500">Perfil</div>
                        <div className="flex gap-2" role="group" aria-label="Perfil">
                          {(catalogo?.perfiles ?? []).map((p) => (
                            <button key={p.id} type="button" aria-pressed={m.perfil === p.id} onClick={() => { if (m.perfil !== p.id) void deFabrica(m, p.id); }}
                              className={`px-3 py-1 rounded-full text-[0.75rem] font-semibold border cursor-pointer ${m.perfil === p.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-neutral-700 text-slate-500'}`}>
                              {p.nombre}
                            </button>
                          ))}
                        </div>
                        {perfilInfo(m.perfil) && <p className="text-[0.75rem] text-slate-500">{perfilInfo(m.perfil)!.explicacion}</p>}
                      </div>

                      {grupos.map(([grupo, permisos]) => (
                        <div key={grupo} className="space-y-1.5">
                          <div className="text-[0.75rem] font-bold uppercase tracking-wider text-slate-500">{grupo}</div>
                          {permisos.map((p) => (
                            <label key={p.clave} className="flex items-start gap-3 cursor-pointer py-1">
                              <IOSToggle checked={!!m.permisos[p.clave]} onChange={(v) => void cambiar(m, { permisos: { [p.clave]: v } })} ariaLabel={p.nombre} />
                              <span className="min-w-0"><b className="text-[0.8125rem]">{p.nombre}</b><span className="block text-[0.75rem] text-slate-500 leading-snug">{p.explicacion}</span>
                                {p.todoLalan && m.alcance === 'suyos' && !!m.permisos[p.clave] && <span className="block text-[0.75rem] text-amber-600 dark:text-amber-400 leading-snug">Es de todo Lalan: solo le sirve si atiende todos los salones.</span>}</span>
                            </label>
                          ))}
                        </div>
                      ))}

                      <div className="space-y-1.5">
                        <div className="text-[0.75rem] font-bold uppercase tracking-wider text-slate-500">Qué salones atiende</div>
                        <div className="flex gap-2">
                          {(['todos', 'suyos'] as Alcance[]).map((a) => (
                            <button key={a} type="button" onClick={() => void cambiar(m, { alcance: a })}
                              className={`px-3 py-1 rounded-full text-[0.75rem] font-semibold border cursor-pointer ${m.alcance === a ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-neutral-700 text-slate-500'}`}>
                              {a === 'todos' ? 'Todos los salones' : 'Solo los suyos'}
                            </button>
                          ))}
                        </div>
                        {m.alcance === 'suyos' && <SalonesDe m={m} nombres={nombres} onCambio={(ids) => void cambiar(m, { salones: ids })} />}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void deFabrica(m, m.perfil)} className={BOTON}><RotateCcw className="w-3.5 h-3.5" /> Volver a lo de fábrica de {perfilInfo(m.perfil)?.nombre ?? m.perfil}</button>
                        <button type="button" onClick={() => setVerHecho(verHecho === m.id ? null : m.id)} className={BOTON}><History className="w-3.5 h-3.5" /> Lo que hizo</button>
                      </div>
                      {verHecho === m.id && <LoQueHizo id={m.id} onAbrirNegocio={onAbrirNegocio} />}

                      <div className="pt-2 border-t border-slate-100 dark:border-neutral-800">
                        {ascender?.id === m.id ? (
                          <div className="flex flex-wrap items-end gap-2">
                            <label className="text-[0.75rem] font-bold">Tu código de dos pasos
                              <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={ascender.codigo} onChange={(e) => setAscender({ id: m.id, codigo: e.target.value })}
                                className="mt-1 block w-32 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-sm tracking-widest" />
                            </label>
                            <button type="button" disabled={ascender.codigo.replace(/\D/g, '').length !== 6} onClick={() => void hacerSuperAdmin(m)} className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">Hacer super admin</button>
                            <button type="button" onClick={() => setAscender(null)} className="text-xs text-slate-500 cursor-pointer">Cancelar</button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => setAscender({ id: m.id, codigo: '' })} className="text-xs font-semibold text-slate-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer">
                            <ShieldCheck className="w-3.5 h-3.5" /> Hacer super admin (solo si de verdad hace falta otro)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </section>
    {modalConfirmar}
  </>);
};
