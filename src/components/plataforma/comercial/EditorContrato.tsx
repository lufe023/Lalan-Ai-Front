import React, { useCallback, useEffect, useState } from 'react';
import { FilePlus2, FileSignature, Loader2, Lock, Save, Trash2 } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { IOSModal } from '../../ui/IOSModal';
import { CampoNumero } from '../../ui/CampoNumero';
import { comoPregunta, useConfirmar } from '../../ui/ModalConfirmar';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import {
  Contrato, dia, dinero, esTerminosEquipo, MONEDAS, pct, resumenContrato, TerminosEmbajador, TerminosEquipo,
} from './tipos';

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

/** Lo que gana un embajador */
const TerminosDeEmbajador: React.FC<{ t: TerminosEmbajador; moneda: string; onCambio: (t: TerminosEmbajador) => void }> = ({ t, moneda, onCambio }) => {
  const k = t.comision;
  const poner = (c: Partial<TerminosEmbajador['comision']>) => onCambio({ comision: { ...k, ...c } });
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

/** Una versión del contrato, como se lee */
const Version: React.FC<{ c: Contrato }> = ({ c }) => {
  const t = c.terminos;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[0.8125rem]">Versión {c.version}</b>
        <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-bold ${ESTADO[c.estado].clase}`}>{ESTADO[c.estado].texto}</span>
        <span className="text-[0.75rem] text-slate-500 dark:text-neutral-400">desde el {dia(c.vigenteDesde)}{c.vigenteHasta ? ` hasta el ${dia(c.vigenteHasta)}` : ''} · {c.moneda}</span>
      </div>
      <p className="text-[0.8125rem] text-slate-700 dark:text-neutral-200">{resumenContrato(c)}</p>
      {esTerminosEquipo(t) && (
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
          Tope por embajador {pct(t.topeEmbajadorBp)} · {t.soporte.cobra ? `gana ${pct(t.soporte.bp)} de los salones que atiende` : 'no gana de los salones que solo atiende'} ·
          Plan Gratis: la diferencia la pone {t.diferencia.planGratis === 'lalan' ? 'Lalan' : 'el equipo'} · promociones: {t.diferencia.promociones === 'lalan' ? 'Lalan' : 'el equipo'}
        </p>
      )}
      {!esTerminosEquipo(t) && t.comision.tipo === 'fijo' && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{dinero(t.comision.montoCent, c.moneda)} por salón al mes</p>}
      {c.notas && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 italic">«{c.notas}»</p>}
      {c.firmadoEn && <p className="text-[0.6875rem] text-slate-400 dark:text-neutral-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Firmado el {dia(c.firmadoEn)}. No se cambia: para otros términos se hace una versión nueva.</p>}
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
  const [b, setB] = useState<Borrador | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const q = esDeEquipo ? `equipoId=${de.equipoId}` : `embajadorId=${(de as { embajadorId: string }).embajadorId}`;

  const cargar = useCallback(async () => {
    try {
      const r = await api.get<{ contratos: Contrato[]; iniciales: TerminosEmbajador | TerminosEquipo }>(`/plataforma/comercial/contratos?${q}`);
      setLista(r.contratos);
      setIniciales(r.iniciales);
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
      terminos: firmado?.terminos ?? iniciales!,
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
              {historial.map((c) => <li key={c.id} className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3"><Version c={c} /></li>)}
            </ul>
          </section>
        )}
      </div>
      {modalConfirmar}
    </IOSModal>
  );
};
