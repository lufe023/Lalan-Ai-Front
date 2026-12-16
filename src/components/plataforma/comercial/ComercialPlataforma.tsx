import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArchiveRestore, ChevronDown, Copy, Eye, FileText, KeyRound, Loader2, LogIn, Megaphone, MessageCircle, Pencil, Plus, Search, UserX, Users, X } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import { IOSSegmentedControl } from '../../ui/IOSSegmentedControl';
import { comoPregunta, useConfirmar } from '../../ui/ModalConfirmar';
import { EditorContrato } from './EditorContrato';
import { PagosYCostos } from './PagosYCostos';
import { LibroComisiones } from './LibroComisiones';
import { MiPortal } from './MiPortal';
import { ClaveParaCompartir } from '../ClaveParaCompartir';
import { BotonAtras } from '../../ui/BotonAtras';
import {
  dia, Embajador, enlaceDe, EquipoComercial, FichaEmbajador, nombreTipo, ORIGEN, resumenContrato, TIPOS_EMBAJADOR, TipoEmbajador, venceTexto,
} from './tipos';

const TARJETA = 'rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 p-3';
const CAMPO = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
const BOTON = 'text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 cursor-pointer';
const PILDORA = 'px-2 py-0.5 rounded-full text-[0.6875rem] font-bold';
const ETIQUETA = 'text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300';

type Vista = 'embajadores' | 'equipos' | 'pagos' | 'comisiones';
interface Persona { id: string; name: string; email: string; perfil: string; active: boolean }

/** El contrato en una línea, o lo que falta */
const LineaContrato: React.FC<{ contrato: EquipoComercial['contrato']; borrador: boolean }> = ({ contrato, borrador }) => (
  <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
    {contrato ? <>Contrato v{contrato.version}: {resumenContrato(contrato)}</> : <span className="text-amber-700 dark:text-amber-300">Sin contrato firmado</span>}
    {contrato && contrato.diasParaVencer !== null && contrato.diasParaVencer !== undefined && contrato.diasParaVencer <= 30 && (
      <span className={`${PILDORA} ml-1.5 ${contrato.diasParaVencer <= 0 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}`}>
        {contrato.diasParaVencer <= 0 ? `${venceTexto(contrato.diasParaVencer)}: no cobra` : venceTexto(contrato.diasParaVencer)}
      </span>
    )}
    {borrador && <span className={`${PILDORA} ml-1.5 bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300`}>borrador por firmar</span>}
  </p>
);

/** El formulario de un embajador: nuevo o para corregir */
const FormEmbajador: React.FC<{
  equipos: EquipoComercial[]; inicial?: FichaEmbajador; equipoInicial?: string; onListo: () => void; onCancelar: () => void;
}> = ({ equipos, inicial, equipoInicial, onListo, onCancelar }) => {
  const activos = equipos.filter((e) => !e.archivado);
  const [f, setF] = useState({
    nombre: inicial?.nombre ?? '', tipo: (inicial?.tipo ?? 'vendedor') as TipoEmbajador, equipoId: inicial?.equipoId ?? equipoInicial ?? activos[0]?.id ?? '',
    telefono: inicial?.telefono ?? '', correo: inicial?.correo ?? '', codigo: inicial?.codigo ?? '', datosPago: inicial?.datosPago ?? '', notas: inicial?.notas ?? '',
  });
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setOcupado(true); setError('');
    try {
      const cuerpo = {
        nombre: f.nombre.trim(), tipo: f.tipo, equipoId: f.equipoId, codigo: f.codigo.trim() || undefined,
        telefono: f.telefono.trim() || (inicial ? null : undefined), correo: f.correo.trim() || (inicial ? null : undefined),
        datosPago: f.datosPago.trim() || (inicial ? null : undefined), notas: f.notas.trim() || (inicial ? null : undefined),
      };
      if (inicial) await api.patch(`/plataforma/comercial/embajadores/${inicial.id}`, { ...cuerpo, equipoId: f.equipoId !== inicial.equipoId ? f.equipoId : undefined });
      else await api.post('/plataforma/comercial/embajadores', cuerpo);
      onListo();
    } catch (err) { setError((err as Error).message); } finally { setOcupado(false); }
  };
  return (
    <form onSubmit={enviar} className={`${TARJETA} border-[var(--primary)]/50 space-y-3`}>
      <div className="flex justify-between items-center">
        <b className="text-[0.9375rem]">{inicial ? `Corregir a ${inicial.nombre}` : 'Nuevo embajador'}</b>
        <button type="button" onClick={onCancelar} aria-label="Cancelar" className="cursor-pointer"><X className="w-4 h-4 text-slate-400 dark:text-neutral-500" /></button>
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        <label className="space-y-1 block"><span className={ETIQUETA}>Nombre</span>
          <input required minLength={2} maxLength={80} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} className={CAMPO} placeholder="Ej.: Ana Martínez" /></label>
        <div className="space-y-1"><span className={ETIQUETA}>Qué es</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Qué es">
            {TIPOS_EMBAJADOR.map((t) => (
              <button key={t.id} type="button" aria-pressed={f.tipo === t.id} onClick={() => setF({ ...f, tipo: t.id })}
                className={`px-3 py-1.5 rounded-full border text-[0.75rem] font-semibold cursor-pointer ${f.tipo === t.id ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300'}`}>{t.nombre}</button>
            ))}
          </div>
        </div>
        {activos.length > 1 && (
          <label className="space-y-1 block"><span className={ETIQUETA}>Equipo</span>
            <select value={f.equipoId} onChange={(e) => setF({ ...f, equipoId: e.target.value })} className={CAMPO}>
              {activos.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select></label>
        )}
        <label className="space-y-1 block"><span className={ETIQUETA}>Código de su enlace <span className="font-normal text-slate-400 dark:text-neutral-500">(vacío = de su nombre)</span></span>
          <input maxLength={30} value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value.toUpperCase() })} className={CAMPO} placeholder="ANA" /></label>
        <label className="space-y-1 block"><span className={ETIQUETA}>WhatsApp</span>
          <input type="tel" maxLength={24} value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} className={CAMPO} placeholder="809 555 1234" /></label>
        <label className="space-y-1 block"><span className={ETIQUETA}>Correo</span>
          <input type="email" maxLength={120} value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} className={CAMPO} /></label>
      </div>
      <label className="space-y-1 block"><span className={ETIQUETA}>Cómo se le paga <span className="font-normal text-slate-400 dark:text-neutral-500">(banco, cuenta; se guarda cifrado)</span></span>
        <textarea rows={2} maxLength={1000} value={f.datosPago} onChange={(e) => setF({ ...f, datosPago: e.target.value })} className={CAMPO} /></label>
      <label className="space-y-1 block"><span className={ETIQUETA}>Notas</span>
        <textarea rows={2} maxLength={1000} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} className={CAMPO} /></label>
      {error && <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>}
      <button type="submit" disabled={ocupado} className="px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
        {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} {inicial ? 'Guardar' : 'Agregar embajador'}
      </button>
    </form>
  );
};

/**
 * Su entrada a Lalan: con ella ve solo su portal (sus salones, su comisión,
 * sus pagos). Solo el super admin la da o la quita.
 */
const EntradaEmbajador: React.FC<{ f: FichaEmbajador; onCambio: () => void; onVerPortal: () => void }> = ({ f, onCambio, onVerPortal }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [email, setEmail] = useState(f.entrada?.email ?? f.correo ?? '');
  const [pidiendo, setPidiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [clave, setClave] = useState<{ email: string; clave: string } | null>(null);
  const dar = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    const correo = email.trim().toLowerCase();
    if (!correo) return;
    if (f.entrada?.activa && !(await confirmar(comoPregunta(`¿Darle una clave nueva a ${f.nombre}? La que tenía deja de servir y se le cierran las sesiones.`, 'Clave nueva')))) return;
    setOcupado(true);
    try {
      const r = await api.post<{ claveTemporal: string }>(`/plataforma/soporte/embajadores/${f.id}`, { email: correo });
      setClave({ email: correo, clave: r.claveTemporal }); setPidiendo(false); onCambio();
    } catch (e) { showToast('No se pudo', (e as Error).message, 'warning'); } finally { setOcupado(false); }
  };
  const quitar = async () => {
    if (!(await confirmar({ titulo: `¿Quitarle la entrada a ${f.nombre}?`, mensaje: 'Ya no podrá ver su portal y se le cierran las sesiones. Sus salones y comisiones no cambian; se la puedes volver a dar.', textoConfirmar: 'Quitar entrada', tono: 'peligro' }))) return;
    try { await api.post(`/plataforma/soporte/embajadores/${f.id}/quitar`, {}); onCambio(); }
    catch (e) { showToast('No se pudo', (e as Error).message, 'warning'); }
  };
  const telefono = f.telefono ? f.telefono.replace(/\D/g, '').replace(/^(809|829|849)/, '1$1') : null;
  return (
    <div className="space-y-1.5">
      <div className={ETIQUETA}>Su portal</div>
      {clave && <ClaveParaCompartir nombre={f.nombre} email={clave.email} clave={clave.clave} telefono={telefono} onListo={() => setClave(null)} />}
      {!clave && (
        <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">
          {f.entrada?.activa
            ? <>Entra con <b>{f.entrada.email}</b> y ve solo lo suyo: sus salones, su comisión y sus pagos.</>
            : f.entrada ? <>Tenía entrada con <b>{f.entrada.email}</b>, pero está quitada.</>
              : 'Todavía no entra a Lalan. Con entrada ve solo lo suyo: sus salones, su comisión y sus pagos.'}
        </p>
      )}
      {pidiendo && (
        <form onSubmit={dar} className="flex flex-wrap gap-1.5 items-center">
          <input type="email" required autoFocus maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Su correo" aria-label="Correo con que entra" className={`${CAMPO} flex-1 min-w-[200px]`} />
          <button type="submit" disabled={ocupado} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50">{ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />} Darle entrada</button>
          <button type="button" onClick={() => setPidiendo(false)} className="px-3 py-2 rounded-xl text-[0.75rem] font-bold text-slate-500 dark:text-neutral-400 cursor-pointer">Cancelar</button>
        </form>
      )}
      {!pidiendo && (
        <div className="flex flex-wrap gap-1.5">
          {!f.entrada?.activa && !f.archivado && <button type="button" onClick={() => setPidiendo(true)} className={BOTON}><LogIn className="w-3.5 h-3.5" /> Darle entrada</button>}
          {f.entrada?.activa && <button type="button" onClick={() => void dar()} disabled={ocupado} className={BOTON}><KeyRound className="w-3.5 h-3.5" /> Clave nueva</button>}
          {f.entrada?.activa && <button type="button" onClick={() => void quitar()} className={BOTON}><UserX className="w-3.5 h-3.5" /> Quitar entrada</button>}
          <button type="button" onClick={onVerPortal} className={BOTON}><Eye className="w-3.5 h-3.5" /> Ver su portal</button>
        </div>
      )}
      {modalConfirmar}
    </div>
  );
};

/** El portal de alguien tal como lo ve esa persona (para el super admin) */
const VerPortal: React.FC<{ ver: { equipo: string } | { embajador: string }; nombre: string; onCerrar: () => void }> = ({ ver, nombre, onCerrar }) => createPortal(
  <div className="fixed inset-0 z-[70] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={`Portal de ${nombre}`} onClick={onCerrar}>
    <div className="w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-neutral-950 p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2">
        <BotonAtras onVolver={onCerrar} enDialogo />
        <div className="min-w-0">
          <b className="text-[0.9375rem] text-slate-900 dark:text-neutral-100">Lo que ve {nombre}</b>
          <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Su pestaña «Lo mío», tal cual</p>
        </div>
      </div>
      <MiPortal ver={ver} />
    </div>
  </div>,
  document.body,
);

/** La ficha de un embajador: su enlace, sus salones, cómo se le paga */
const Ficha: React.FC<{
  id: string; equipos: EquipoComercial[]; onCambio: () => void; onContrato: (e: { id: string; nombre: string }) => void; onAbrirNegocio?: (id: string) => void;
}> = ({ id, equipos, onCambio, onContrato, onAbrirNegocio }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const { puede, esSuperAdmin } = usePuedeEquipo();
  const [f, setF] = useState<FichaEmbajador | null>(null);
  const [editar, setEditar] = useState(false);
  const [verPortal, setVerPortal] = useState(false);
  const [error, setError] = useState('');
  const cargar = useCallback(() => { api.get<FichaEmbajador>(`/plataforma/comercial/embajadores/${id}`).then(setF).catch((e) => setError((e as Error).message)); }, [id]);
  useEffect(cargar, [cargar]);
  if (error) return <p className="text-[0.75rem] text-rose-600" role="alert">{error}</p>;
  if (!f) return <div className="flex items-center gap-2 text-[0.75rem] text-slate-500 dark:text-neutral-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>;
  if (editar) return <FormEmbajador equipos={equipos} inicial={f} onCancelar={() => setEditar(false)} onListo={() => { setEditar(false); cargar(); onCambio(); }} />;

  const enlace = enlaceDe(f.codigo);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlace); showToast('Enlace copiado', enlace, 'success'); }
    catch { showToast('No se pudo copiar', enlace, 'warning'); }
  };
  const mensaje = `Hola ${f.nombre.split(' ')[0]}, este es tu enlace de Lalan. Cada salón que cree su cuenta con él queda contigo: ${enlace}`;
  const archivar = async () => {
    const ok = await confirmar(comoPregunta(f.archivado
      ? `¿Volver a activar a ${f.nombre}? Su enlace vuelve a funcionar.`
      : `¿Archivar a ${f.nombre}? Su enlace deja de funcionar. Sus salones de antes y sus contratos quedan en el historial.`, f.archivado ? 'Activar' : 'Archivar'));
    if (!ok) return;
    try { await api.patch(`/plataforma/comercial/embajadores/${f.id}`, { archivado: !f.archivado }); cargar(); onCambio(); }
    catch (e) { showToast('No se pudo', (e as Error).message, 'warning'); }
  };
  const actuales = f.salones.filter((s) => !s.hasta);
  const antes = f.salones.filter((s) => s.hasta);
  return (
    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-neutral-800">
      <div className="space-y-1.5">
        <div className={ETIQUETA}>Su enlace</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <code className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-neutral-800 text-[0.75rem] break-all">{enlace}</code>
          <button type="button" onClick={() => void copiar()} className={BOTON}><Copy className="w-3.5 h-3.5" /> Copiar</button>
          {f.telefono && (
            <a href={`https://wa.me/${f.telefono.replace(/\D/g, '').replace(/^(809|829|849)/, '1$1')}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener" className="text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white hover:bg-emerald-700">
              <MessageCircle className="w-3.5 h-3.5" /> Mandárselo
            </a>
          )}
        </div>
        <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Quien entra por aquí y crea su cuenta queda con {f.nombre.split(' ')[0]}. En la página solo se ve su primer nombre.</p>
      </div>
      <div className="space-y-1">
        <div className={ETIQUETA}>Salones de hoy ({actuales.length})</div>
        {actuales.length === 0 && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Todavía ninguno.</p>}
        <ul className="flex flex-wrap gap-1.5">
          {actuales.map((s) => (
            <li key={s.id}>
              <button type="button" disabled={!onAbrirNegocio || !s.salon} onClick={() => s.salon && onAbrirNegocio?.(s.salon.id)}
                className="px-2.5 py-1 rounded-full bg-[var(--primary)]/10 text-[0.75rem] font-semibold hover:underline cursor-pointer disabled:cursor-default">
                {s.salon?.name ?? 'Salón'} <span className="font-normal text-slate-500 dark:text-neutral-400">· desde {dia(s.desde)} · {ORIGEN[s.origen]}</span>
              </button>
            </li>
          ))}
        </ul>
        {antes.length > 0 && (
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Antes tuvo: {antes.map((s) => `${s.salon?.name ?? 'un salón'} (${dia(s.desde)} → ${dia(s.hasta!)})`).join(', ')}</p>
        )}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1"><div className={ETIQUETA}>Cómo se le paga</div>
          <p className="text-[0.8125rem] whitespace-pre-line">{f.datosPago || <span className="text-slate-500 dark:text-neutral-400">Sin anotar</span>}</p></div>
        <div className="space-y-1"><div className={ETIQUETA}>Contacto</div>
          <p className="text-[0.8125rem]">{[f.telefono, f.correo].filter(Boolean).join(' · ') || <span className="text-slate-500 dark:text-neutral-400">Sin anotar</span>}</p></div>
      </div>
      {f.notas && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 italic">«{f.notas}»</p>}
      {esSuperAdmin && <EntradaEmbajador f={f} onCambio={cargar} onVerPortal={() => setVerPortal(true)} />}
      {verPortal && <VerPortal ver={{ embajador: f.id }} nombre={f.nombre} onCerrar={() => setVerPortal(false)} />}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onContrato({ id: f.id, nombre: f.nombre })} className={BOTON}><FileText className="w-3.5 h-3.5" /> Contrato</button>
        {puede('comercial.embajadores') && <button type="button" onClick={() => setEditar(true)} className={BOTON}><Pencil className="w-3.5 h-3.5" /> Corregir</button>}
        {puede('comercial.embajadores') && (
          <button type="button" onClick={() => void archivar()} className={BOTON}>
            {f.archivado ? <><ArchiveRestore className="w-3.5 h-3.5" /> Activar</> : <><Archive className="w-3.5 h-3.5" /> Archivar</>}
          </button>
        )}
      </div>
      {modalConfirmar}
    </div>
  );
};

/** Un equipo: quién lo maneja, cuántos embajadores y salones, su contrato */
const TarjetaEquipo: React.FC<{
  e: EquipoComercial; personas: Persona[]; onCambio: () => void; onContrato: () => void; onVerEmbajadores: () => void;
}> = ({ e, personas, onCambio, onContrato, onVerEmbajadores }) => {
  const { esSuperAdmin } = usePuedeEquipo();
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [editar, setEditar] = useState<{ nombre: string; responsableId: string } | null>(null);
  const [verPortal, setVerPortal] = useState(false);
  const guardar = async (cambio: Record<string, unknown>) => {
    try { await api.patch(`/plataforma/comercial/equipos/${e.id}`, cambio); setEditar(null); onCambio(); }
    catch (err) { showToast('No se pudo guardar', (err as Error).message, 'warning'); }
  };
  const archivar = async () => {
    if (!(await confirmar(comoPregunta(e.archivado ? `¿Volver a activar ${e.nombre}?` : `¿Archivar ${e.nombre}? Sus contratos y su historial quedan guardados.`, e.archivado ? 'Activar' : 'Archivar')))) return;
    await guardar({ archivado: !e.archivado });
  };
  return (
    <div className={`${TARJETA} space-y-2 ${e.archivado ? 'opacity-60' : ''}`}>
      {editar ? (
        <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
          <label className="space-y-1 block"><span className={ETIQUETA}>Nombre</span>
            <input value={editar.nombre} onChange={(x) => setEditar({ ...editar, nombre: x.target.value })} maxLength={80} className={CAMPO} /></label>
          {!e.esLalan && (
            <label className="space-y-1 block"><span className={ETIQUETA}>Lo maneja</span>
              <select value={editar.responsableId} onChange={(x) => setEditar({ ...editar, responsableId: x.target.value })} className={CAMPO}>
                <option value="">El super admin</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.name}{p.perfil === 'socio' ? ' (socio)' : ''}</option>)}
              </select></label>
          )}
          <div className="flex gap-1.5">
            <button type="button" onClick={() => void guardar({ nombre: editar.nombre.trim(), responsableId: e.esLalan ? undefined : editar.responsableId || null })} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold cursor-pointer">Guardar</button>
            <button type="button" onClick={() => setEditar(null)} className="px-3 py-2 rounded-xl text-[0.75rem] font-bold text-slate-500 dark:text-neutral-400 cursor-pointer">Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <b className="text-[0.9375rem]">{e.nombre}</b>
              {e.esLalan && <span className={`${PILDORA} bg-[var(--primary)]/10 text-[var(--primary)]`}>Lalan · los directos</span>}
              {e.archivado && <span className={`${PILDORA} bg-slate-100 text-slate-500 dark:bg-neutral-800`}>Archivado</span>}
            </div>
            <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{e.esLalan ? 'Lo maneja el super admin' : `Lo maneja ${e.responsable?.name ?? 'el super admin'}`} · {e.embajadores} {e.embajadores === 1 ? 'embajador' : 'embajadores'} · {e.salones} {e.salones === 1 ? 'salón' : 'salones'}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={onVerEmbajadores} className={BOTON}><Megaphone className="w-3.5 h-3.5" /> Embajadores</button>
            {!e.esLalan && <button type="button" onClick={onContrato} className={BOTON}><FileText className="w-3.5 h-3.5" /> Contrato</button>}
            {esSuperAdmin && !e.esLalan && <button type="button" onClick={() => setVerPortal(true)} className={BOTON}><Eye className="w-3.5 h-3.5" /> Su portal</button>}
            {esSuperAdmin && <button type="button" onClick={() => setEditar({ nombre: e.nombre, responsableId: e.responsableId ?? '' })} className={BOTON}><Pencil className="w-3.5 h-3.5" /> Corregir</button>}
            {esSuperAdmin && !e.esLalan && <button type="button" onClick={() => void archivar()} className={BOTON}>{e.archivado ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}</button>}
          </div>
        </div>
      )}
      {!e.esLalan && <LineaContrato contrato={e.contrato} borrador={e.borrador} />}
      {verPortal && <VerPortal ver={{ equipo: e.id }} nombre={e.responsable?.name ?? e.nombre} onCerrar={() => setVerPortal(false)} />}
      {modalConfirmar}
    </div>
  );
};

/**
 * Plataforma → Comercial: quién trae los salones. Los embajadores (con su
 * enlace, sus salones y su contrato) y los equipos que los agrupan (el de
 * Lalan y el de cada socio). El socio ve solo su equipo.
 */
export const ComercialPlataforma: React.FC<{ onAbrirNegocio?: (id: string) => void }> = ({ onAbrirNegocio }) => {
  const { esSuperAdmin, puede } = usePuedeEquipo();
  const [vista, setVista] = useState<Vista>('embajadores');
  const [equipos, setEquipos] = useState<EquipoComercial[] | null>(null);
  const [embajadores, setEmbajadores] = useState<Embajador[] | null>(null);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [q, setQ] = useState('');
  const [filtroEquipo, setFiltroEquipo] = useState('');
  const [verArchivados, setVerArchivados] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [nuevoEquipo, setNuevoEquipo] = useState<{ nombre: string; responsableId: string } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [contrato, setContrato] = useState<{ de: { equipoId: string } | { embajadorId: string }; titulo: string } | null>(null);
  const [error, setError] = useState('');

  const cargarEquipos = useCallback(() => { api.get<EquipoComercial[]>('/plataforma/comercial/equipos').then(setEquipos).catch((e) => setError((e as Error).message)); }, []);
  const cargarEmbajadores = useCallback(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (filtroEquipo) p.set('equipoId', filtroEquipo);
    if (verArchivados) p.set('archivados', 'si');
    api.get<Embajador[]>(`/plataforma/comercial/embajadores?${p}`).then(setEmbajadores).catch((e) => setError((e as Error).message));
  }, [q, filtroEquipo, verArchivados]);
  useEffect(() => {
    cargarEquipos();
    if (esSuperAdmin) api.get<Persona[]>('/plataforma/soporte').then((l) => setPersonas(l.filter((p) => p.active))).catch(() => undefined);
  }, [cargarEquipos, esSuperAdmin]);
  useEffect(() => { const t = setTimeout(cargarEmbajadores, q ? 250 : 0); return () => clearTimeout(t); }, [cargarEmbajadores, q]);
  const recargar = () => { cargarEquipos(); cargarEmbajadores(); };
  const nombreEquipo = useMemo(() => new Map((equipos ?? []).map((e) => [e.id, e.nombre])), [equipos]);
  const variosEquipos = (equipos?.filter((e) => !e.archivado).length ?? 0) > 1;

  const crearEquipo = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!nuevoEquipo) return;
    try { await api.post('/plataforma/comercial/equipos', { nombre: nuevoEquipo.nombre.trim(), responsableId: nuevoEquipo.responsableId || null }); setNuevoEquipo(null); cargarEquipos(); }
    catch (e) { setError((e as Error).message); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <IOSSegmentedControl id="comercial-vista" options={[{ id: 'embajadores', label: 'Embajadores' }, { id: 'equipos', label: 'Equipos' }, { id: 'pagos', label: 'Pagos y costos' }, { id: 'comisiones', label: 'Comisiones' }]} value={vista} onChange={(v) => setVista(v as Vista)} size="sm" />
        {vista === 'embajadores' && puede('comercial.embajadores') && !nuevo && (
          <button type="button" onClick={() => setNuevo(true)} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 cursor-pointer"><Plus className="w-4 h-4" /> Nuevo embajador</button>
        )}
        {vista === 'equipos' && esSuperAdmin && !nuevoEquipo && (
          <button type="button" onClick={() => setNuevoEquipo({ nombre: '', responsableId: '' })} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 cursor-pointer"><Users className="w-4 h-4" /> Nuevo equipo</button>
        )}
      </div>
      {error && <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>}

      {vista === 'embajadores' && (
        <>
          {nuevo && equipos && <FormEmbajador equipos={equipos} equipoInicial={filtroEquipo || undefined} onCancelar={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar(); }} />}
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código" aria-label="Buscar embajador"
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]" />
            </label>
            {variosEquipos && (
              <select value={filtroEquipo} onChange={(e) => setFiltroEquipo(e.target.value)} aria-label="Equipo" className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]">
                <option value="">Todos los equipos</option>
                {equipos!.filter((e) => !e.archivado).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            )}
            <label className="flex items-center gap-1.5 text-[0.75rem] text-slate-500 dark:text-neutral-400 cursor-pointer">
              <input type="checkbox" checked={verArchivados} onChange={(e) => setVerArchivados(e.target.checked)} className="accent-[var(--primary)]" /> Ver archivados
            </label>
          </div>
          {!embajadores && <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-neutral-400"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>}
          {embajadores?.length === 0 && (
            <div className={`${TARJETA} text-center py-8 space-y-1`}>
              <Megaphone className="w-6 h-6 mx-auto text-[var(--primary)]" />
              <p className="text-sm font-semibold">{q || filtroEquipo ? 'Nadie con esa búsqueda.' : 'Todavía no hay embajadores.'}</p>
              <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Un embajador es quien recomienda Lalan: un vendedor, una influencer, una clienta. Recibe un enlace y los salones que entran por él quedan con él.</p>
            </div>
          )}
          <ul className="space-y-2">
            {embajadores?.map((e) => (
              <li key={e.id} className={`${TARJETA} ${e.archivado ? 'opacity-60' : ''}`}>
                <button type="button" onClick={() => setAbierto(abierto === e.id ? null : e.id)} aria-expanded={abierto === e.id} className="w-full text-left flex items-start justify-between gap-2 cursor-pointer">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="text-[0.9375rem]">{e.nombre}</b>
                      <span className={`${PILDORA} bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300`}>{nombreTipo(e.tipo)}</span>
                      <code className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">{e.codigo}</code>
                      {e.archivado && <span className={`${PILDORA} bg-slate-100 text-slate-500 dark:bg-neutral-800`}>Archivado</span>}
                    </div>
                    <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{e.salones} {e.salones === 1 ? 'salón' : 'salones'} hoy{variosEquipos ? ` · ${nombreEquipo.get(e.equipoId) ?? ''}` : ''}</p>
                    <LineaContrato contrato={e.contrato} borrador={e.borrador} />
                  </div>
                  <ChevronDown className={`w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0 mt-1 transition-transform ${abierto === e.id ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {abierto === e.id && equipos && (
                  <Ficha id={e.id} equipos={equipos} onCambio={recargar} onAbrirNegocio={onAbrirNegocio}
                    onContrato={(x) => setContrato({ de: { embajadorId: x.id }, titulo: x.nombre })} />
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {vista === 'equipos' && (
        <>
          {nuevoEquipo && (
            <form onSubmit={crearEquipo} className={`${TARJETA} border-[var(--primary)]/50 grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end`}>
              <label className="space-y-1 block"><span className={ETIQUETA}>Nombre del equipo</span>
                <input required minLength={2} maxLength={80} value={nuevoEquipo.nombre} onChange={(e) => setNuevoEquipo({ ...nuevoEquipo, nombre: e.target.value })} className={CAMPO} placeholder="Ej.: Equipo de Juan" /></label>
              <label className="space-y-1 block"><span className={ETIQUETA}>Lo maneja</span>
                <select value={nuevoEquipo.responsableId} onChange={(e) => setNuevoEquipo({ ...nuevoEquipo, responsableId: e.target.value })} className={CAMPO}>
                  <option value="">El super admin</option>
                  {personas.map((p) => <option key={p.id} value={p.id}>{p.name}{p.perfil === 'socio' ? ' (socio)' : ''}</option>)}
                </select></label>
              <div className="flex gap-1.5">
                <button type="submit" className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold cursor-pointer">Crear</button>
                <button type="button" onClick={() => setNuevoEquipo(null)} className="px-3 py-2 rounded-xl text-[0.75rem] font-bold text-slate-500 dark:text-neutral-400 cursor-pointer">Cancelar</button>
              </div>
              <p className="sm:col-span-3 text-[0.6875rem] text-slate-500 dark:text-neutral-400">Quien lo maneja ve los salones del equipo y, con sus permisos encendidos en Equipo, agrega embajadores y les prepara el contrato. Solo tú lo firmas.</p>
            </form>
          )}
          {!equipos && <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-neutral-400"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>}
          {equipos?.length === 0 && <p className="text-sm text-slate-500 dark:text-neutral-400">Todavía no manejas ningún equipo. Pídele al super admin que te ponga al frente del tuyo.</p>}
          <ul className="space-y-2">
            {equipos?.map((e) => (
              <li key={e.id}>
                <TarjetaEquipo e={e} personas={personas} onCambio={recargar}
                  onContrato={() => setContrato({ de: { equipoId: e.id }, titulo: e.nombre })}
                  onVerEmbajadores={() => { setFiltroEquipo(e.id); setVista('embajadores'); }} />
              </li>
            ))}
          </ul>
        </>
      )}

      {vista === 'pagos' && <PagosYCostos onAbrirNegocio={onAbrirNegocio} />}
      {vista === 'comisiones' && <LibroComisiones />}

      {/* Uno por contrato: al pasar de un embajador a un equipo no queda nada del anterior */}
      {contrato && <EditorContrato key={JSON.stringify(contrato.de)} abierto de={contrato.de} titulo={contrato.titulo} onCerrar={() => setContrato(null)} onCambio={recargar} />}
    </div>
  );
};
