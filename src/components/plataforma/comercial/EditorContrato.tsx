import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Archive, Check, FilePlus2, FileSignature, FileText, Loader2, Lock, Paperclip, PenLine, Save, Trash2, Upload, Wallet } from 'lucide-react';
import { api, blobProtegido, subirArchivo } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { IOSModal } from '../../ui/IOSModal';
import { CampoNumero } from '../../ui/CampoNumero';
import { comoPregunta, useConfirmar } from '../../ui/ModalConfirmar';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import {
  Contrato, dia, dinero, Duracion, esTerminosEquipo, Inscripcion, MONEDAS, NivelInscripcion, pct, resumenContrato, TerminosEmbajador, TerminosEquipo,
  venceTexto,
} from './tipos';
import { EditorTextoContrato } from './EditorTextoContrato';

const CAMPO = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
/** Para números cortos (porcentajes, montos): sin w-full, que pisaría el ancho */
const CAMPO_CORTO = 'px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-right';
const ETIQUETA = 'text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300';
const AYUDA = 'text-[0.6875rem] text-slate-500 dark:text-neutral-400';
const CHIP = 'px-3 py-1.5 rounded-full border text-[0.75rem] font-semibold cursor-pointer';
const chip = (activo: boolean) => `${CHIP} ${activo ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300'}`;

/** El primer día del mes que viene, en "2027-01-01" */
const primeroDelMesQueViene = () => {
  const h = new Date();
  return new Date(h.getFullYear(), h.getMonth() + 1, 1).toLocaleDateString('en-CA');
};
/** Lo que se guarda como fecha: el inicio de ese día en hora dominicana */
const inicioDelDia = (d: string) => new Date(`${d}T00:00:00-04:00`).toISOString();

interface Borrador { id?: string; vigenteDesde: string; moneda: string; terminos: TerminosEmbajador | TerminosEquipo; notas: string }

/** Los términos de la versión nueva a partir de la firmada: misma duración; la inscripción pasa a ser la renovación */
function renovar(t: TerminosEmbajador | TerminosEquipo, iniciales: TerminosEmbajador | TerminosEquipo): TerminosEmbajador | TerminosEquipo {
  const duracionMeses = t.duracionMeses === undefined ? iniciales.duracionMeses : t.duracionMeses;
  if (!esTerminosEquipo(t)) return { ...t, duracionMeses };
  const i = t.inscripcion;
  const base = (iniciales as TerminosEquipo).inscripcion!;
  const inscripcion = i ? { ...i, montoCent: i.fundador ? 0 : i.renovacionCent } : base;
  return { ...t, duracionMeses, inscripcion };
}

const ESTADO: Record<Contrato['estado'], { texto: string; clase: string }> = {
  firmado: { texto: 'Firmado', clase: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  borrador: { texto: 'Borrador', clase: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  descartado: { texto: 'Descartado', clase: 'bg-slate-100 text-slate-500 dark:bg-neutral-800' },
};

const DeQuien: React.FC<{ valor: 'lalan' | 'equipo'; onCambio: (v: 'lalan' | 'equipo') => void; etiqueta: string }> = ({ valor, onCambio, etiqueta }) => (
  <div className="space-y-1">
    <div className={ETIQUETA}>{etiqueta}</div>
    <div className="flex gap-1.5" role="group" aria-label={etiqueta}>
      <button type="button" aria-pressed={valor === 'lalan'} onClick={() => onCambio('lalan')} className={chip(valor === 'lalan')}>La pone Lalan</button>
      <button type="button" aria-pressed={valor === 'equipo'} onClick={() => onCambio('equipo')} className={chip(valor === 'equipo')}>La pone el equipo</button>
    </div>
  </div>
);

const Porcentaje: React.FC<{ bp: number; onCambio: (bp: number) => void; etiqueta: string }> = ({ bp, onCambio, etiqueta }) => (
  <label className="flex items-center gap-1.5">
    <CampoNumero valor={bp / 100} conMiles={false} decimales={2} onCambio={(n) => onCambio(Math.min(10_000, Math.max(0, Math.round((n ?? 0) * 100))))} aria-label={etiqueta} className={`${CAMPO_CORTO} w-24`} />
    <span className="text-[0.8125rem]">%</span>
  </label>
);

/** Cuánto dura: el socio y el embajador firman por un tiempo y renuevan */
const DuracionContrato: React.FC<{ valor: Duracion | undefined; onCambio: (v: Duracion) => void; desde: string; deshabilitado?: boolean }> = ({ valor, onCambio, desde, deshabilitado }) => {
  const meses = valor ?? null;
  let fin: string | null = null;
  if (meses && desde) {
    const d = new Date(`${desde}T12:00:00`);
    const dia0 = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + meses);
    d.setDate(Math.min(dia0, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    fin = d.toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  return (
    <div className="space-y-1">
      <div className={ETIQUETA}>Cuánto dura</div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cuánto dura">
        {[6, 12, 24].map((n) => (
          <button key={n} type="button" disabled={deshabilitado} aria-pressed={meses === n} onClick={() => onCambio(n)} className={chip(meses === n)}>{n === 12 ? '1 año' : n === 24 ? '2 años' : '6 meses'}</button>
        ))}
        <label className="flex items-center gap-1.5 text-[0.8125rem]">
          <CampoNumero valor={meses ?? undefined} conMiles={false} decimales={0} onCambio={(n) => onCambio(n ? Math.min(60, Math.max(1, Math.round(n))) : null)} aria-label="Meses que dura" className={`${CAMPO_CORTO} w-20`} />
          meses
        </label>
        <button type="button" disabled={deshabilitado} aria-pressed={meses === null} onClick={() => onCambio(null)} className={chip(meses === null)}>Sin fecha de fin</button>
      </div>
      <p className={AYUDA}>
        {fin ? <>Vence el <b>{fin}</b>. Desde ese día deja de cobrar hasta que se firme la renovación. Te aviso 30 días antes, 7 días antes y el día que vence.</> : 'Sigue hasta que alguien lo termine.'}
      </p>
    </div>
  );
};

/** Lo que paga el socio por entrar y renovar. Montos libres; los niveles son atajos */
const InscripcionSocio: React.FC<{ i: Inscripcion; moneda: string; niveles: NivelInscripcion[]; onCambio: (i: Inscripcion) => void; conRenovacion: boolean }> = ({ i, moneda, niveles, onCambio, conRenovacion }) => {
  const elegido = niveles.find((n) => (n.clave === 'fundador' ? i.fundador : !i.fundador && n.montoCent === i.montoCent && n.incluye === i.incluye));
  return (
    <div className="space-y-3 rounded-xl bg-slate-50/70 dark:bg-neutral-800/40 p-3">
      <div className="space-y-1">
        <div className={ETIQUETA}>Inscripción del socio</div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atajos de inscripción">
          {niveles.map((n) => (
            <button key={n.clave} type="button" aria-pressed={elegido?.clave === n.clave}
              onClick={() => onCambio({ ...i, fundador: n.clave === 'fundador', montoCent: n.montoCent, incluye: n.incluye, renovacionCent: n.clave === 'fundador' ? 0 : n.montoCent })}
              className={chip(elegido?.clave === n.clave)}>
              {n.nombre}{n.montoCent ? ` · ${dinero(n.montoCent, 'DOP')}` : ' · gratis'}
            </button>
          ))}
        </div>
        <p className={AYUDA}>Son atajos: el monto y lo que incluye se escriben como quieras.</p>
      </div>
      {i.fundador ? (
        <p className="text-[0.8125rem] text-slate-700 dark:text-neutral-200">Socio fundador: entra sin pagar inscripción. Queda escrito en su contrato para que nadie más lo reclame.</p>
      ) : (
        <div className="space-y-1">
          <div className={ETIQUETA}>Paga al firmar ({moneda})</div>
          <CampoNumero valor={i.montoCent / 100} decimales={2} onCambio={(n) => onCambio({ ...i, montoCent: Math.max(0, Math.round((n ?? 0) * 100)) })} aria-label="Monto de la inscripción" className={`${CAMPO_CORTO} w-40`} />
        </div>
      )}
      <label className="space-y-1 block">
        <span className={ETIQUETA}>Qué recibe con ella</span>
        <textarea value={i.incluye} onChange={(e) => onCambio({ ...i, incluye: e.target.value })} rows={2} maxLength={300} className={CAMPO} placeholder="Entrenamiento, su portal, cuenta demo, volantes…" />
      </label>
      {conRenovacion && (
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className={ETIQUETA}>Para renovar paga ({moneda})</div>
            <CampoNumero valor={i.renovacionCent / 100} decimales={2} onCambio={(n) => onCambio({ ...i, renovacionCent: Math.max(0, Math.round((n ?? 0) * 100)) })} aria-label="Monto de la renovación" className={`${CAMPO_CORTO} w-40`} />
          </div>
          <div className="space-y-1">
            <div className={ETIQUETA}>Renueva gratis si llega a</div>
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="flex items-center gap-1.5 text-[0.8125rem]">
                <CampoNumero valor={i.renovacionGratisConSalones ?? undefined} conMiles={false} decimales={0}
                  onCambio={(n) => onCambio({ ...i, renovacionGratisConSalones: n ? Math.max(1, Math.round(n)) : null })} aria-label="Salones para renovar gratis" className={`${CAMPO_CORTO} w-20`} />
                salones pagando
              </label>
            </div>
            <p className={AYUDA}>Vacío = siempre paga la renovación.</p>
          </div>
        </div>
      )}
    </div>
  );
};

/** Lo que gana un embajador */
const TerminosDeEmbajador: React.FC<{ t: TerminosEmbajador; moneda: string; onCambio: (t: TerminosEmbajador) => void }> = ({ t, moneda, onCambio }) => {
  const k = t.comision;
  const poner = (c: Partial<TerminosEmbajador['comision']>) => onCambio({ ...t, comision: { ...k, ...c } });
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <div className={ETIQUETA}>Cómo gana</div>
        <div className="flex gap-1.5" role="group" aria-label="Cómo gana">
          <button type="button" aria-pressed={k.tipo === 'porcentaje'} onClick={() => poner({ tipo: 'porcentaje' })} className={chip(k.tipo === 'porcentaje')}>Un porcentaje</button>
          <button type="button" aria-pressed={k.tipo === 'fijo'} onClick={() => poner({ tipo: 'fijo' })} className={chip(k.tipo === 'fijo')}>Un monto fijo</button>
        </div>
      </div>
      {k.tipo === 'porcentaje' ? (
        <div className="space-y-1">
          <div className={ETIQUETA}>De lo que paga cada salón que trajo, cada mes</div>
          <Porcentaje bp={k.bp} onCambio={(bp) => poner({ bp })} etiqueta="Porcentaje de comisión" />
        </div>
      ) : (
        <div className="space-y-1">
          <div className={ETIQUETA}>Por cada salón que trajo y paga, cada mes ({moneda})</div>
          <CampoNumero valor={k.montoCent / 100} decimales={2} onCambio={(n) => poner({ montoCent: Math.max(0, Math.round((n ?? 0) * 100)) })} aria-label="Monto fijo por salón" className={`${CAMPO_CORTO} w-40`} />
        </div>
      )}
      <div className="space-y-1">
        <div className={ETIQUETA}>Por cuánto tiempo</div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={k.meses === null} onClick={() => poner({ meses: k.meses === null ? 12 : null })} className={chip(k.meses === null)}>Mientras el salón pague</button>
          {k.meses !== null && (
            <label className="flex items-center gap-1.5 text-[0.8125rem]">
              <CampoNumero valor={k.meses} conMiles={false} decimales={0} onCambio={(n) => poner({ meses: Math.min(120, Math.max(1, Math.round(n ?? 1))) })} aria-label="Meses que cobra" className={`${CAMPO_CORTO} w-20`} />
              meses desde que llega cada salón
            </label>
          )}
        </div>
      </div>
    </div>
  );
};

/** El acuerdo de un equipo (el de un socio) con Lalan */
const TerminosDeEquipo: React.FC<{ t: TerminosEquipo; onCambio: (t: TerminosEquipo) => void }> = ({ t, onCambio }) => (
  <div className="space-y-3">
    <p className={AYUDA}>Cada mes, de lo que paga cada salón del equipo se restan los pagos de mantenimiento (IA, servidores), repartidos en partes iguales entre los salones. Lo que queda se reparte así:</p>
    <div className="grid sm:grid-cols-2 gap-3">
      <div className="space-y-1">
        <div className={ETIQUETA}>Parte de Lalan</div>
        <Porcentaje bp={t.parteLalanBp} onCambio={(parteLalanBp) => onCambio({ ...t, parteLalanBp })} etiqueta="Parte de Lalan" />
        <p className={AYUDA}>El equipo se queda con {pct(10_000 - t.parteLalanBp)}, y de ahí paga a sus embajadores.</p>
      </div>
      <div className="space-y-1">
        <div className={ETIQUETA}>Lo más que puede darle a un embajador</div>
        <Porcentaje bp={t.topeEmbajadorBp} onCambio={(topeEmbajadorBp) => onCambio({ ...t, topeEmbajadorBp })} etiqueta="Tope por embajador" />
      </div>
    </div>
    <div className="space-y-1">
      <div className={ETIQUETA}>Salones que atiende sin haberlos traído</div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={!t.soporte.cobra} onClick={() => onCambio({ ...t, soporte: { cobra: false, bp: 0 } })} className={chip(!t.soporte.cobra)}>No gana de esos</button>
        <button type="button" aria-pressed={t.soporte.cobra} onClick={() => onCambio({ ...t, soporte: { cobra: true, bp: t.soporte.bp || 500 } })} className={chip(t.soporte.cobra)}>Gana un porcentaje</button>
        {t.soporte.cobra && <Porcentaje bp={t.soporte.bp} onCambio={(bp) => onCambio({ ...t, soporte: { cobra: true, bp } })} etiqueta="Porcentaje por dar soporte" />}
      </div>
    </div>
    <div className="grid sm:grid-cols-2 gap-3">
      <DeQuien etiqueta="Si un salón del Plan Gratis cuesta más de lo que paga, la diferencia…" valor={t.diferencia.planGratis} onCambio={(planGratis) => onCambio({ ...t, diferencia: { ...t.diferencia, planGratis } })} />
      <DeQuien etiqueta="Si una promoción del equipo cuesta más de lo que paga, la diferencia…" valor={t.diferencia.promociones} onCambio={(promociones) => onCambio({ ...t, diferencia: { ...t.diferencia, promociones } })} />
    </div>
  </div>
);

/** Abrir un PDF protegido en otra pestaña (en iPhone, en la misma) */
const abrir = async (ruta: string) => {
  const url = await blobProtegido(ruta);
  const w = window.open(url, '_blank');
  if (!w) window.location.href = url;
};

const MEDIOS = [
  { id: 'transferencia', nombre: 'Transferencia' }, { id: 'efectivo', nombre: 'Efectivo' }, { id: 'tarjeta', nombre: 'Tarjeta' }, { id: 'otro', nombre: 'Otro' },
];

/** Anotar que pagó la inscripción */
const AnotarInscripcion: React.FC<{ c: Contrato; onListo: () => void; onCerrar: () => void }> = ({ c, onListo, onCerrar }) => {
  const { showToast } = useApp();
  const [fecha, setFecha] = useState(new Date().toLocaleDateString('en-CA'));
  const [medio, setMedio] = useState('transferencia');
  const [referencia, setReferencia] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const guardar = async () => {
    setOcupado(true);
    try {
      await api.post(`/plataforma/comercial/contratos/${c.id}/inscripcion`, { pagada: true, fecha: inicioDelDia(fecha), medio, referencia: referencia.trim() || undefined });
      showToast('Inscripción anotada', 'Queda en el contrato.', 'success');
      onListo();
    } catch (e) { showToast('No se pudo anotar', (e as Error).message, 'warning'); } finally { setOcupado(false); }
  };
  return (
    <div className="rounded-xl border border-slate-200 dark:border-neutral-700 p-3 space-y-2">
      <div className="grid sm:grid-cols-3 gap-2">
        <label className="space-y-1 block"><span className={ETIQUETA}>Pagó el</span><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={CAMPO} /></label>
        <label className="space-y-1 block"><span className={ETIQUETA}>Cómo</span>
          <select value={medio} onChange={(e) => setMedio(e.target.value)} className={CAMPO}>{MEDIOS.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
        </label>
        <label className="space-y-1 block"><span className={ETIQUETA}>Referencia</span><input value={referencia} onChange={(e) => setReferencia(e.target.value)} maxLength={120} className={CAMPO} placeholder="Opcional" /></label>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => void guardar()} disabled={ocupado} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
          {ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Anotar pago
        </button>
        <button type="button" onClick={onCerrar} className="px-3 py-2 rounded-xl text-[0.8125rem] font-bold text-slate-500 cursor-pointer">Cancelar</button>
      </div>
    </div>
  );
};

/** El contrato en papel: el PDF para imprimir, el texto editable y el firmado que se sube */
const Papeles: React.FC<{ c: Contrato; esSuperAdmin: boolean; onCambio: () => void; onEditarTexto: () => void }> = ({ c, esSuperAdmin, onCambio, onEditarTexto }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [subiendo, setSubiendo] = useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  const archivos = (c.archivos ?? []).filter((a) => !a.archivadoEn);
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setSubiendo(true);
    try {
      const fd = new FormData(); fd.append('archivo', f);
      await subirArchivo(`/plataforma/comercial/contratos/${c.id}/archivos`, fd, { deLaCadena: true });
      showToast('Contrato firmado subido', f.name, 'success');
      onCambio();
    } catch (e) { showToast('No se pudo subir', (e as Error).message, 'warning'); } finally { setSubiendo(false); if (input.current) input.current.value = ''; }
  };
  const archivar = async (id: string, nombre: string) => {
    if (!(await confirmar({ titulo: '¿Archivar este archivo?', mensaje: `«${nombre}» deja de verse aquí, pero no se borra: queda en el historial.`, textoConfirmar: 'Archivar', tono: 'peligro' }))) return;
    try { await api.post(`/plataforma/comercial/contratos/${c.id}/archivos/${id}/archivar`, {}); onCambio(); }
    catch (e) { showToast('No se pudo archivar', (e as Error).message, 'warning'); }
  };
  const BOTON = 'px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-neutral-800 text-[0.75rem] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => void abrir(`/plataforma/comercial/contratos/${c.id}/modelo`).catch((e) => showToast('No se pudo abrir', (e as Error).message, 'warning'))} className={BOTON}>
          <FileText className="w-3.5 h-3.5" /> Contrato en PDF
        </button>
        <button type="button" onClick={onEditarTexto} className={BOTON}>
          <PenLine className="w-3.5 h-3.5" /> {c.estado === 'borrador' ? 'Editar el texto' : 'Ver el texto'}{c.texto ? ' (editado)' : ''}
        </button>
        {esSuperAdmin && (
          <>
            <button type="button" onClick={() => input.current?.click()} disabled={subiendo} className={BOTON}>
              {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Subir el firmado
            </button>
            <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void subir(e.target.files?.[0])} aria-label="Contrato firmado" />
          </>
        )}
      </div>
      {archivos.length > 0 && (
        <ul className="space-y-1">
          {archivos.map((a) => (
            <li key={a.id} className="flex items-center gap-2 text-[0.75rem]">
              <Paperclip className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <button type="button" onClick={() => void abrir(`/plataforma/comercial/contratos/${c.id}/archivos/${a.id}`).catch((e) => showToast('No se pudo abrir', (e as Error).message, 'warning'))}
                className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline truncate cursor-pointer text-left">{a.nombre}</button>
              <span className="text-slate-400 dark:text-neutral-500 shrink-0">subido el {dia(a.subidoEn)}</span>
              {esSuperAdmin && (
                <button type="button" onClick={() => void archivar(a.id, a.nombre)} aria-label={`Archivar ${a.nombre}`} className="ml-auto p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"><Archive className="w-3.5 h-3.5" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {c.estado === 'firmado' && !archivos.length && <p className={AYUDA}>Todavía no se subió el contrato firmado en papel.</p>}
      {modalConfirmar}
    </div>
  );
};

/** Una versión del contrato, como se lee */
const Version: React.FC<{ c: Contrato; esSuperAdmin: boolean; onCambio: () => void; onEditarTexto: () => void }> = ({ c, esSuperAdmin, onCambio, onEditarTexto }) => {
  const t = c.terminos;
  const [anotando, setAnotando] = useState(false);
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const vence = venceTexto(c.diasParaVencer);
  const insc = esTerminosEquipo(t) ? t.inscripcion : undefined;
  const quitarPago = async () => {
    if (!(await confirmar({ titulo: '¿Quitar el pago de la inscripción?', mensaje: 'Úsalo solo si se anotó por error.', textoConfirmar: 'Quitar', tono: 'peligro' }))) return;
    try { await api.post(`/plataforma/comercial/contratos/${c.id}/inscripcion`, { pagada: false }); onCambio(); }
    catch (e) { showToast('No se pudo quitar', (e as Error).message, 'warning'); }
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[0.8125rem]">Versión {c.version}</b>
        <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-bold ${ESTADO[c.estado].clase}`}>{ESTADO[c.estado].texto}</span>
        <span className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
          desde el {dia(c.vigenteDesde)}{c.vigenteHasta ? ` hasta el ${dia(c.vigenteHasta)}` : c.vence ? `, vence el ${dia(c.vence)}` : ', sin fecha de fin'} · {c.moneda}
        </span>
        {c.estado === 'firmado' && vence && c.diasParaVencer !== null && c.diasParaVencer !== undefined && c.diasParaVencer <= 30 && (
          <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-bold flex items-center gap-1 ${c.diasParaVencer <= 0 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}`}>
            <AlertTriangle className="w-3 h-3" /> {c.diasParaVencer <= 0 ? `${vence[0].toUpperCase()}${vence.slice(1)}: no cobra hasta renovar` : vence}
          </span>
        )}
      </div>
      <p className="text-[0.8125rem] text-slate-700 dark:text-neutral-200">{resumenContrato(c)}</p>
      {esTerminosEquipo(t) && (
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
          Tope por embajador {pct(t.topeEmbajadorBp)} · {t.soporte.cobra ? `gana ${pct(t.soporte.bp)} de los salones que atiende` : 'no gana de los salones que solo atiende'} ·
          Plan Gratis: la diferencia la pone {t.diferencia.planGratis === 'lalan' ? 'Lalan' : 'el equipo'} · promociones: {t.diferencia.promociones === 'lalan' ? 'Lalan' : 'el equipo'}
        </p>
      )}
      {insc && c.estado !== 'descartado' && (
        <div className="flex flex-wrap items-center gap-2 text-[0.75rem]">
          <Wallet className="w-3.5 h-3.5 text-slate-400" />
          {insc.fundador || insc.montoCent === 0 ? (
            <span className="text-slate-600 dark:text-neutral-300">Socio fundador: sin inscripción</span>
          ) : (
            <>
              <span className="text-slate-600 dark:text-neutral-300">Inscripción {dinero(insc.montoCent, c.moneda)}
                {insc.renovacionCent > 0 ? ` · renovación ${dinero(insc.renovacionCent, c.moneda)}${insc.renovacionGratisConSalones ? ` (gratis con ${insc.renovacionGratisConSalones} salones)` : ''}` : ''}</span>
              {c.inscripcionPagadaEn ? (
                <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  Pagada el {dia(c.inscripcionPagadaEn)}{c.inscripcionReferencia ? ` · ${c.inscripcionReferencia}` : ''}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Sin pagar</span>
              )}
              {esSuperAdmin && !c.inscripcionPagadaEn && !anotando && (
                <button type="button" onClick={() => setAnotando(true)} className="font-bold text-[var(--primary)] cursor-pointer">Anotar pago</button>
              )}
              {esSuperAdmin && c.inscripcionPagadaEn && (
                <button type="button" onClick={() => void quitarPago()} className="font-bold text-slate-400 hover:text-rose-600 cursor-pointer">Quitar</button>
              )}
            </>
          )}
        </div>
      )}
      {anotando && <AnotarInscripcion c={c} onListo={() => { setAnotando(false); onCambio(); }} onCerrar={() => setAnotando(false)} />}
      {!esTerminosEquipo(t) && t.comision.tipo === 'fijo' && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{dinero(t.comision.montoCent, c.moneda)} por salón al mes</p>}
      {c.notas && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 italic">«{c.notas}»</p>}
      {c.firmadoEn && <p className="text-[0.6875rem] text-slate-400 dark:text-neutral-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Firmado el {dia(c.firmadoEn)}. No se cambia: para otros términos se hace una versión nueva.</p>}
      {c.estado === 'firmado' && <div className="pt-1"><Papeles c={c} esSuperAdmin={esSuperAdmin} onCambio={onCambio} onEditarTexto={onEditarTexto} /></div>}
      {modalConfirmar}
    </div>
  );
};

/**
 * El contrato de un equipo o de un embajador, con todas sus versiones. Se
 * prepara un borrador; al firmarlo (solo el super admin) queda fijo para
 * siempre y la versión anterior deja de valer el día que empieza esta.
 */
export const EditorContrato: React.FC<{
  de: { equipoId: string } | { embajadorId: string }; titulo: string; abierto: boolean; onCerrar: () => void; onCambio?: () => void;
}> = ({ de, titulo, abierto, onCerrar, onCambio }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const { esSuperAdmin, puede } = usePuedeEquipo();
  const esDeEquipo = 'equipoId' in de;
  const puedePreparar = esSuperAdmin || (!esDeEquipo && puede('comercial.embajadores'));
  const [lista, setLista] = useState<Contrato[] | null>(null);
  const [iniciales, setIniciales] = useState<TerminosEmbajador | TerminosEquipo | null>(null);
  const [niveles, setNiveles] = useState<NivelInscripcion[]>([]);
  const [textoDe, setTextoDe] = useState<string | null>(null);
  const [b, setB] = useState<Borrador | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const q = esDeEquipo ? `equipoId=${de.equipoId}` : `embajadorId=${(de as { embajadorId: string }).embajadorId}`;

  const cargar = useCallback(async () => {
    try {
      const r = await api.get<{ contratos: Contrato[]; iniciales: TerminosEmbajador | TerminosEquipo; niveles?: NivelInscripcion[] }>(`/plataforma/comercial/contratos?${q}`);
      setLista(r.contratos);
      setIniciales(r.iniciales);
      setNiveles(r.niveles ?? []);
      const abiertoB = r.contratos.find((c) => c.estado === 'borrador');
      setB(abiertoB ? { id: abiertoB.id, vigenteDesde: abiertoB.vigenteDesde.slice(0, 10), moneda: abiertoB.moneda, terminos: abiertoB.terminos, notas: abiertoB.notas ?? '' } : null);
    } catch (e) { setError((e as Error).message); }
  }, [q]);
  useEffect(() => { if (abierto) { setError(''); void cargar(); } }, [abierto, cargar]);

  const nueva = () => {
    const firmado = lista?.find((c) => c.estado === 'firmado');
    setB({
      vigenteDesde: firmado ? primeroDelMesQueViene() : new Date().toLocaleDateString('en-CA'),
      moneda: firmado?.moneda ?? 'USD',
      // Una renovación copia los términos; un socio que ya pagó su inscripción renueva con el monto de renovación
      terminos: firmado ? renovar(firmado.terminos, iniciales!) : iniciales!,
      notas: '',
    });
  };

  const guardar = async (): Promise<string | null> => {
    if (!b) return null;
    setOcupado(true); setError('');
    try {
      const cuerpo = { vigenteDesde: inicioDelDia(b.vigenteDesde), moneda: b.moneda, terminos: b.terminos, notas: b.notas.trim() || (b.id ? null : undefined) };
      const c = b.id
        ? await api.patch<Contrato>(`/plataforma/comercial/contratos/${b.id}`, cuerpo)
        : await api.post<Contrato>('/plataforma/comercial/contratos', { ...de, ...cuerpo });
      await cargar(); onCambio?.();
      return c.id;
    } catch (e) { setError((e as Error).message); return null; } finally { setOcupado(false); }
  };

  const firmar = async () => {
    if (!b) return;
    const ok = await confirmar(comoPregunta(
      `¿Firmar la versión del ${dia(inicioDelDia(b.vigenteDesde))}? Firmado no se cambia nunca. Si después hace falta otro porcentaje, se hace una versión nueva desde una fecha. La versión anterior deja de valer ese día.`,
      'Firmar',
    ));
    if (!ok) return;
    const id = await guardar();
    if (!id) return;
    setOcupado(true);
    try {
      await api.post(`/plataforma/comercial/contratos/${id}/firmar`, {});
      showToast('Contrato firmado', 'Desde ahora no se cambia. Para otros términos, una versión nueva.', 'success');
      await cargar(); onCambio?.();
    } catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  };

  const descartar = async () => {
    if (!b?.id) { setB(null); return; }
    if (!(await confirmar(comoPregunta('¿Descartar este borrador? Queda en el historial como descartado.', 'Descartar')))) return;
    setOcupado(true);
    try { await api.post(`/plataforma/comercial/contratos/${b.id}/descartar`, {}); await cargar(); onCambio?.(); }
    catch (e) { setError((e as Error).message); } finally { setOcupado(false); }
  };

  const historial = (lista ?? []).filter((c) => c.estado !== 'borrador');
  return (
    <IOSModal isOpen={abierto} onClose={onCerrar} title={titulo} subtitle={esDeEquipo ? 'Contrato del equipo con Lalan' : 'Contrato del embajador'} height="94%" forma="ventana">
      <div className="p-4 space-y-4">
        {!lista && !error && <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-neutral-400"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>}
        {error && <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>}

        {lista && b && (
          <section className="rounded-2xl border border-amber-300/70 dark:border-amber-700/60 p-3 space-y-3" aria-label="Borrador">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-bold ${ESTADO.borrador.clase}`}>Borrador</span>
              <span className={AYUDA}>{esSuperAdmin ? 'Vale cuando lo firmes.' : 'Vale cuando el super admin lo firme.'}</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className={ETIQUETA}>Vale desde</span>
                <input type="date" value={b.vigenteDesde} onChange={(e) => setB({ ...b, vigenteDesde: e.target.value })} disabled={!puedePreparar} className={CAMPO} />
              </label>
              <label className="space-y-1 block">
                <span className={ETIQUETA}>Se le paga en</span>
                <select value={b.moneda} onChange={(e) => setB({ ...b, moneda: e.target.value })} disabled={!puedePreparar} className={CAMPO}>
                  {[...new Set([b.moneda, ...MONEDAS])].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
                <span className={AYUDA}>Si un salón paga en otra moneda, se convierte con la tasa del día del cobro y la tasa queda guardada.</span>
              </label>
            </div>
            <DuracionContrato valor={b.terminos.duracionMeses} desde={b.vigenteDesde} deshabilitado={!puedePreparar} onCambio={(duracionMeses) => setB({ ...b, terminos: { ...b.terminos, duracionMeses } })} />
            {esDeEquipo && (b.terminos as TerminosEquipo).inscripcion && (
              <InscripcionSocio i={(b.terminos as TerminosEquipo).inscripcion!} moneda={b.moneda} niveles={niveles} conRenovacion={!!b.terminos.duracionMeses}
                onCambio={(inscripcion) => setB({ ...b, terminos: { ...(b.terminos as TerminosEquipo), inscripcion } })} />
            )}
            {esDeEquipo && !(b.terminos as TerminosEquipo).inscripcion && esSuperAdmin && (
              <button type="button" onClick={() => setB({ ...b, terminos: { ...(b.terminos as TerminosEquipo), inscripcion: (iniciales as TerminosEquipo).inscripcion } })}
                className="text-[0.8125rem] font-bold text-[var(--primary)] cursor-pointer">+ Ponerle inscripción</button>
            )}
            {esDeEquipo
              ? <TerminosDeEquipo t={b.terminos as TerminosEquipo} onCambio={(terminos) => setB({ ...b, terminos })} />
              : <TerminosDeEmbajador t={b.terminos as TerminosEmbajador} moneda={b.moneda} onCambio={(terminos) => setB({ ...b, terminos })} />}
            <label className="space-y-1 block">
              <span className={ETIQUETA}>Notas del acuerdo</span>
              <textarea value={b.notas} onChange={(e) => setB({ ...b, notas: e.target.value })} rows={2} maxLength={2000} disabled={!puedePreparar} className={CAMPO} placeholder="Lo que hablaron y no cabe arriba" />
            </label>
            {puedePreparar && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void guardar().then((id) => id && showToast('Borrador guardado', 'Vale cuando se firme.', 'success'))} disabled={ocupado}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
                  {ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar borrador
                </button>
                {esSuperAdmin && (
                  <button type="button" onClick={() => void firmar()} disabled={ocupado}
                    className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
                    <FileSignature className="w-3.5 h-3.5" /> Firmar
                  </button>
                )}
                <button type="button" onClick={() => void guardar().then((id) => id && abrir(`/plataforma/comercial/contratos/${id}/modelo`)).catch((e) => setError((e as Error).message))} disabled={ocupado}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
                  <FileText className="w-3.5 h-3.5" /> Ver en PDF
                </button>
                <button type="button" onClick={() => void guardar().then((id) => id && setTextoDe(id))} disabled={ocupado}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
                  <PenLine className="w-3.5 h-3.5" /> Editar el texto
                </button>
                <button type="button" onClick={() => void descartar()} disabled={ocupado}
                  className="px-3 py-2 rounded-xl text-rose-600 text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" /> Descartar
                </button>
              </div>
            )}
          </section>
        )}

        {lista && !b && puedePreparar && iniciales && (
          <button type="button" onClick={nueva} className="w-full px-3 py-2.5 rounded-xl border border-dashed border-[var(--primary)]/60 text-[var(--primary)] text-[0.8125rem] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <FilePlus2 className="w-4 h-4" /> {historial.some((c) => c.estado === 'firmado') ? 'Nueva versión desde una fecha' : 'Preparar el contrato'}
          </button>
        )}
        {lista && !b && !puedePreparar && !historial.length && <p className="text-sm text-slate-500 dark:text-neutral-400">Todavía no tiene contrato. Lo prepara el super admin.</p>}

        {historial.length > 0 && (
          <section className="space-y-2" aria-label="Versiones">
            <div className="text-[0.75rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">Versiones</div>
            <ul className="space-y-2">
              {historial.map((c) => (
                <li key={c.id} className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3">
                  <Version c={c} esSuperAdmin={esSuperAdmin} onCambio={() => { void cargar(); onCambio?.(); }} onEditarTexto={() => setTextoDe(c.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {modalConfirmar}
      {textoDe && <EditorTextoContrato contratoId={textoDe} onCerrar={() => { setTextoDe(null); void cargar(); }} />}
    </IOSModal>
  );
};
