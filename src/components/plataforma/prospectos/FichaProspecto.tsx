import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Bot, Copy, Instagram, Loader2, MessageCircle, Mic, Send, Sparkles, StickyNote, Trash2 } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { IOSModal } from '../../ui/IOSModal';
import { IOSToggle } from '../../ui/IOSToggle';
import { useConfirmar } from '../../ui/ModalConfirmar';
import { COLOR_ETAPA, ETAPAS, Etapa, EventoProspecto, Ficha, NOMBRE_ETAPA, diaRd, hora, telefonoBonito, waMe } from './tipos';
import { DatosProspecto } from './DatosProspecto';
import { useLineaSoporte } from '../../../services/lineaSoporte';

const CAMPO = 'mt-1 w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-sm font-normal';
const BOTON = 'text-xs font-bold flex items-center justify-center gap-1 px-3 py-2 rounded-xl cursor-pointer disabled:opacity-50';

/** La ficha de un prospecto: la charla, el borrador de la vendedora, la etapa y el seguimiento */
export const FichaProspecto: React.FC<{ id: string | null; onCerrar: () => void; onCambio: () => void }> = ({ id, onCerrar, onCambio }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const linea = useLineaSoporte();
  const [f, setF] = useState<Ficha | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [indicacion, setIndicacion] = useState('');
  const [nota, setNota] = useState('');
  const [borrador, setBorrador] = useState('');
  const [enVoz, setEnVoz] = useState(false);
  /** La charla baja sola a lo último, sin mover la hoja (arriba está el borrador) */
  const charla = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async (pid: string) => {
    try { setF(await api.get<Ficha>(`/plataforma/prospectos/${pid}`)); }
    catch (e) { showToast('No se pudo abrir', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'); onCerrar(); }
  }, [showToast, onCerrar]);

  useEffect(() => { setF(null); setMensaje(''); setIndicacion(''); setNota(''); if (id) void cargar(id); }, [id, cargar]);

  const pendiente = f?.eventos.filter((e) => e.tipo === 'borrador' && e.estado === 'pendiente').at(-1) ?? null;
  useEffect(() => { setBorrador(pendiente?.texto ?? ''); setEnVoz(!!pendiente?.enVoz); }, [pendiente?.id, pendiente?.texto, pendiente?.enVoz]);
  useEffect(() => { const c = charla.current; if (c) c.scrollTop = c.scrollHeight; }, [f?.eventos.length]);

  /** Una acción que devuelve la ficha nueva */
  const hacer = async (clave: string, accion: () => Promise<Ficha>, ok?: string) => {
    setOcupado(clave);
    try {
      setF(await accion());
      onCambio();
      if (ok) showToast(ok, '', 'success');
      return true;
    } catch (e) {
      showToast('No se pudo', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning');
      return false;
    } finally { setOcupado(null); }
  };

  const cambiar = (c: Record<string, unknown>) => (f ? hacer('cambiar', () => api.patch<Ficha>(`/plataforma/prospectos/${f.id}`, c)) : Promise.resolve(false));

  const copiar = async (t: string) => {
    try { await navigator.clipboard.writeText(t); showToast('Copiado', 'Listo para pegar.', 'success'); }
    catch { showToast('No se pudo copiar', 'Selecciónalo y cópialo a mano.', 'info'); }
  };

  const archivar = async () => {
    if (!f) return;
    if (!f.archivado && !(await confirmar({ titulo: `¿Archivar ${f.salon}?`, mensaje: 'Sale de tus listas y la vendedora deja de escribirle. Lo encuentras en Archivados y lo puedes sacar cuando quieras.', textoConfirmar: 'Archivar' }))) return;
    setOcupado('archivar');
    try {
      await api.post(`/plataforma/prospectos/${f.id}/archivar`, { archivado: !f.archivado });
      onCambio();
      if (!f.archivado) onCerrar(); else await cargar(f.id);
    } catch (e) { showToast('No se pudo', (e as Error)?.message || '', 'warning'); }
    finally { setOcupado(null); }
  };

  const primerMensaje = f && f.etapa === 'por_contactar' ? f.mensajeInicial : null;

  return (
    <IOSModal isOpen={!!id} onClose={onCerrar} title={f?.salon ?? 'Prospecto'} subtitle={f ? [f.contacto, f.tipo, f.sector, f.ciudad].filter(Boolean).join(' · ') || undefined : undefined} forma="ventana" id="ficha-prospecto">
      {modalConfirmar}
      {!f && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Abriendo…</div>}
      {f && (
        <div className="space-y-4 text-slate-900 dark:text-neutral-100">
          {/* Escribirle: WhatsApp e Instagram */}
          <div className="flex flex-wrap gap-2">
            {f.telefono && (
              <a href={f.enlaces.whatsapp ?? waMe(f.telefono)} target="_blank" rel="noreferrer" className={`${BOTON} bg-emerald-500 text-white`}>
                <MessageCircle className="w-4 h-4" /> {primerMensaje ? 'Escribirle el primer mensaje' : `WhatsApp ${telefonoBonito(f.telefono)}`}
              </a>
            )}
            {f.enlaces.instagram && (
              <a href={f.enlaces.instagram} target="_blank" rel="noreferrer" className={`${BOTON} bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white`}><Instagram className="w-4 h-4" /> @{f.instagram}</a>
            )}
            {primerMensaje && (
              <button type="button" onClick={() => void copiar(primerMensaje)} className={`${BOTON} bg-slate-100 dark:bg-neutral-800`}><Copy className="w-3.5 h-3.5" /> Copiar el mensaje</button>
            )}
            {f.salonCliente && <span className="text-xs self-center text-emerald-600 font-bold">Ya es cliente: {f.salonCliente.name}</span>}
          </div>
          {primerMensaje && (
            <p className="text-[0.6875rem] text-slate-500">
              El botón verde abre WhatsApp con el mensaje ya escrito. Ábrelo en el teléfono de la línea de soporte ({linea.bonito}) para que la charla quede aquí.
              {f.instagram ? ' En Instagram el mensaje no se puede llevar: cópialo y pégalo en el chat.' : ''}
            </p>
          )}

          {/* El borrador de la vendedora */}
          {pendiente && (
            <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-900/20 p-3 space-y-2">
              <p className="text-[0.8125rem] font-bold flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-amber-500" /> La vendedora quiere mandar esto</p>
              <textarea value={borrador} onChange={(e) => setBorrador(e.target.value)} rows={Math.min(8, Math.max(3, Math.ceil(borrador.length / 60)))} maxLength={4000} className={CAMPO} />
              <div className="flex flex-wrap gap-2">
                {f.ventanaAbierta && !pendiente.fueraDeVentana ? (
                  <button type="button" disabled={!!ocupado || !borrador.trim()} onClick={() => void hacer('enviar', () => api.post<Ficha>(`/plataforma/prospectos/borradores/${pendiente.id}/enviar`, { texto: borrador, enVoz }), 'Enviado')} className={`${BOTON} bg-[var(--primary)] text-white`}>
                    {ocupado === 'enviar' ? <Loader2 className="w-4 h-4 animate-spin" /> : enVoz ? <Mic className="w-4 h-4" /> : <Send className="w-4 h-4" />} {enVoz ? 'Enviar nota de voz' : 'Enviar'}
                  </button>
                ) : f.telefono && (
                  <a href={waMe(f.telefono, borrador)} target="_blank" rel="noreferrer" className={`${BOTON} bg-emerald-500 text-white`}><MessageCircle className="w-4 h-4" /> Mandarlo desde mi WhatsApp</a>
                )}
                {f.ventanaAbierta && !pendiente.fueraDeVentana && (
                  <button type="button" onClick={() => setEnVoz(!enVoz)} aria-pressed={enVoz} title="Con la voz de Lalan (Azure). Los precios, fechas y horas salen después por escrito."
                    className={`${BOTON} ${enVoz ? 'bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]' : 'bg-slate-100 dark:bg-neutral-800'}`}>
                    <Mic className="w-3.5 h-3.5" /> Nota de voz
                  </button>
                )}
                <button type="button" disabled={!!ocupado} onClick={() => void hacer('descartar', () => api.post<Ficha>(`/plataforma/prospectos/borradores/${pendiente.id}/descartar`, {}))} className={`${BOTON} bg-slate-100 dark:bg-neutral-800`}><Trash2 className="w-3.5 h-3.5" /> No mandar</button>
              </div>
              {!(f.ventanaAbierta && !pendiente.fueraDeVentana) && (
                <p className="text-[0.6875rem] text-slate-500">Pasaron más de 24 horas desde que te escribió: WhatsApp no deja que salga desde Lalan. Mándalo tú y queda marcado como enviado aquí.</p>
              )}
            </div>
          )}

          {/* La vendedora en este chat */}
          <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[0.8125rem] font-bold flex items-center gap-1.5"><Bot className="w-4 h-4 text-[var(--primary)]" /> La vendedora atiende este chat</p>
                <p className="text-[0.6875rem] text-slate-500">
                  {f.vendedora
                    ? 'Contesta cuando te escriban y da los seguimientos. Te avisa antes de mandar (o manda sola si lo encendiste en «La vendedora»).'
                    : 'Apagada: cuando te escriban te aviso y contestas tú. También la enciendes escribiendo «/lalan» en el chat desde tu teléfono.'}
                </p>
              </div>
              <IOSToggle checked={f.vendedora} disabled={!!ocupado || !f.telefono} onChange={(v) => void hacer('vendedora', () => api.post<Ficha>(`/plataforma/prospectos/${f.id}/vendedora`, { encendida: v }))} ariaLabel="La vendedora atiende este chat" />
            </div>
            <div className="flex gap-2">
              <input value={indicacion} onChange={(e) => setIndicacion(e.target.value)} maxLength={1000} placeholder="Pídele algo (opcional): «ofrécele la demo el jueves»" className={`${CAMPO} mt-0 flex-1`} />
              <button type="button" disabled={!!ocupado} onClick={() => void hacer('pedir', () => api.post<Ficha>(`/plataforma/prospectos/${f.id}/borrador`, { texto: indicacion.trim() || undefined })).then((ok) => { if (ok) setIndicacion(''); })}
                className={`${BOTON} bg-[var(--primary)]/10 text-[var(--primary)] shrink-0`}>
                {ocupado === 'pedir' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Que Lalan le escriba
              </button>
            </div>
          </div>

          {/* Etapa y seguimiento */}
          <div className="grid sm:grid-cols-3 gap-2">
            <label className="text-[0.75rem] font-bold">Etapa
              <select value={f.etapa} onChange={(e) => void cambiar({ etapa: e.target.value })} className={`${CAMPO} ${COLOR_ETAPA[f.etapa]}`}>
                {ETAPAS.map((e) => <option key={e} value={e}>{NOMBRE_ETAPA[e as Etapa]}</option>)}
              </select>
            </label>
            <label className="text-[0.75rem] font-bold">Próximo seguimiento
              <input type="date" value={diaRd(f.proximoSeguimiento)} onChange={(e) => void cambiar({ proximoSeguimiento: e.target.value || null })} className={CAMPO} />
            </label>
            <label className="text-[0.75rem] font-bold">Próximo paso
              <input defaultValue={f.proximoPaso ?? ''} key={`paso-${f.proximoPaso}`} maxLength={200} onBlur={(e) => { if (e.target.value.trim() !== (f.proximoPaso ?? '')) void cambiar({ proximoPaso: e.target.value.trim() || null }); }} placeholder="Mandarle el video" className={CAMPO} />
            </label>
          </div>

          {/* La charla */}
          <div ref={charla} className="rounded-2xl bg-slate-50 dark:bg-neutral-800/40 p-3 space-y-2 max-h-[50vh] overflow-y-auto overscroll-contain">
            {f.eventos.filter((e) => e.tipo !== 'borrador').length === 0 && <p className="text-xs text-slate-500 text-center">Todavía no hay nada con este salón.</p>}
            {f.eventos.filter((e) => e.tipo !== 'borrador').map((e) => <Burbuja key={e.id} e={e} contacto={f.contacto} />)}
          </div>

          {/* Escribir tú */}
          {f.telefono && (
            <div className="flex gap-2 items-end">
              <textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} rows={2} maxLength={4000} placeholder={f.ventanaAbierta ? 'Escríbele tú (sale por tu WhatsApp de soporte)' : 'Escríbele tú (se abre tu WhatsApp)'} className={`${CAMPO} mt-0 flex-1`} />
              {f.ventanaAbierta ? (
                <button type="button" disabled={!!ocupado || !mensaje.trim()} onClick={() => void hacer('escribir', () => api.post<Ficha>(`/plataforma/prospectos/${f.id}/escribir`, { texto: mensaje })).then((ok) => { if (ok) setMensaje(''); })} className={`${BOTON} bg-[var(--primary)] text-white`} aria-label="Enviar">
                  {ocupado === 'escribir' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              ) : (
                <a href={waMe(f.telefono, mensaje)} target="_blank" rel="noreferrer" onClick={() => setMensaje('')} className={`${BOTON} bg-emerald-500 text-white`} aria-label="Abrir en mi WhatsApp"><MessageCircle className="w-4 h-4" /></a>
              )}
            </div>
          )}

          {/* Una nota */}
          <div className="flex gap-2">
            <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={2000} placeholder="Anota algo (la vendedora también lo lee)" className={`${CAMPO} mt-0 flex-1`} />
            <button type="button" disabled={!!ocupado || !nota.trim()} onClick={() => void hacer('nota', () => api.post<Ficha>(`/plataforma/prospectos/${f.id}/notas`, { texto: nota })).then((ok) => { if (ok) setNota(''); })} className={`${BOTON} bg-slate-100 dark:bg-neutral-800`}><StickyNote className="w-3.5 h-3.5" /> Anotar</button>
          </div>

          <DatosProspecto f={f} ocupado={ocupado === 'cambiar'} onGuardar={(c) => cambiar(c)} />

          <button type="button" disabled={!!ocupado} onClick={() => void archivar()} className={`${BOTON} bg-slate-100 dark:bg-neutral-800 w-full`}>
            {f.archivado ? <><ArchiveRestore className="w-3.5 h-3.5" /> Sacar de archivados</> : <><Archive className="w-3.5 h-3.5" /> Archivar</>}
          </button>
        </div>
      )}
    </IOSModal>
  );
};

const Burbuja: React.FC<{ e: EventoProspecto; contacto: string | null }> = ({ e, contacto }) => {
  if (e.tipo === 'nota' || e.tipo === 'etapa') {
    return (
      <p className="text-center text-[0.6875rem] text-slate-500">
        {e.tipo === 'etapa' ? '→ ' : ''}{e.texto}{e.quien ? ` · ${e.quien}` : ''} · {hora(e.en)}
      </p>
    );
  }
  const suya = e.tipo === 'entrada';
  const quien = suya ? (contacto || 'Ella') : e.tipo === 'salida' ? 'Lalan' : 'Tú, desde el teléfono';
  return (
    <div className={`flex ${suya ? 'justify-start' : 'justify-end'}`}>
      <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${suya ? 'bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700' : e.tipo === 'salida' ? 'bg-[var(--primary)]/10' : 'bg-emerald-100 dark:bg-emerald-900/30'}`}>
        <p className="text-[0.625rem] font-bold text-slate-500 mb-0.5 flex items-center gap-1">{e.enVoz && <Mic className="w-3 h-3" />}{quien}{e.enVoz ? ' en nota de voz' : ''} · {hora(e.en)}{e.estado === 'fallo' ? ' · no salió' : ''}</p>
        {e.texto}
      </div>
    </div>
  );
};
