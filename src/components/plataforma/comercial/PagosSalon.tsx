import React, { useCallback, useEffect, useState } from 'react';
import { Ban, ChevronDown, Loader2, Plus, Receipt, X } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { CampoNumero } from '../../ui/CampoNumero';
import { useConfirmar } from '../../ui/ModalConfirmar';
import { dinero, MEDIOS_PAGO, nombreMedio, type MedioPago, type PagosDeSalon } from './pagos';

const CAMPO = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
const ETIQUETA = 'text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300';
const PILDORA = 'px-2 py-0.5 rounded-full text-[0.6875rem] font-bold';

const hoy = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
const diaCorto = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Santo_Domingo' });
const diaDe = (iso: string) => new Date(new Date(iso).getTime() - 4 * 3_600_000).toISOString().slice(0, 10);
const finDelDia = (dia: string) => new Date(`${dia}T23:59:00-04:00`).toISOString();
/** Un mes después de lo que ya pagó (o de hoy si está vencido) */
const unMesDespues = (pagadoHasta: string | null) => {
  const base = pagadoHasta && new Date(pagadoHasta).getTime() > Date.now() ? diaDe(pagadoHasta) : hoy();
  const [a, m, d] = base.split('-').map(Number);
  const f = new Date(Date.UTC(a, m, d));
  return f.toISOString().slice(0, 10);
};

/**
 * Los pagos de un salón en su ficha de Plataforma: registrar uno (mueve
 * «Pagado hasta») y ver los anteriores. Anular, solo el super admin.
 */
export const PagosSalon: React.FC<{ negocioId: string; nombre: string; esSuperAdmin: boolean; onCambio: () => void }> = ({ negocioId, nombre, esSuperAdmin, onCambio }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [d, setD] = useState<PagosDeSalon | null>(null);
  const [form, setForm] = useState<null | {
    monto: number | null; moneda: string; tasaUsd: number | null; medio: MedioPago; referencia: string; comisionMedio: number | null; cobradoEn: string; cubreHasta: string; notas: string;
  }>(null);
  const [verTodos, setVerTodos] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try { setD(await api.get<PagosDeSalon>(`/plataforma/pagos/salones/${negocioId}`)); } catch (e) { setError((e as Error).message); }
  }, [negocioId]);
  useEffect(() => { void cargar(); }, [cargar]);

  /* Se abre lleno con lo de siempre: el precio del plan, hoy y un mes más */
  const abrir = () => {
    if (!d) return;
    setError('');
    setForm({
      monto: d.plan?.precio || null, moneda: d.plan?.moneda ?? 'DOP', tasaUsd: null, medio: 'transferencia', referencia: '',
      comisionMedio: null, cobradoEn: hoy(), cubreHasta: unMesDespues(d.pagadoHasta), notas: '',
    });
  };

  const registrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !form.monto) { setError('Escribe cuánto pagó.'); return; }
    setOcupado(true); setError('');
    try {
      const r = await api.post<PagosDeSalon>(`/plataforma/pagos/salones/${negocioId}`, {
        monto: form.monto, moneda: form.moneda, tasaUsd: form.moneda === 'USD' ? undefined : form.tasaUsd ?? undefined, medio: form.medio,
        referencia: form.referencia.trim() || undefined, comisionMedio: form.comisionMedio ?? undefined,
        cobradoEn: new Date(`${form.cobradoEn}T12:00:00-04:00`).toISOString(), cubreHasta: finDelDia(form.cubreHasta), notas: form.notas.trim() || undefined,
      });
      setD(r); setForm(null);
      showToast('Pago registrado', r.pagadoHasta ? `${nombre} queda pagado hasta el ${diaCorto(r.pagadoHasta)}.` : '', 'success');
      onCambio();
    } catch (err) { setError((err as Error).message); } finally { setOcupado(false); }
  };

  /* Anular pide el motivo ahí mismo y después confirma */
  const [anulando, setAnulando] = useState<{ id: string; texto: string; motivo: string } | null>(null);
  const confirmarAnular = async () => {
    if (!anulando || anulando.motivo.trim().length < 3) { setError('Escribe por qué se anula.'); return; }
    if (!(await confirmar({ titulo: `¿Anular el pago de ${anulando.texto}?`, mensaje: 'Queda en la lista marcado como anulado, con el motivo. Si movió «Pagado hasta», vuelve a lo que cubren los otros pagos.', textoConfirmar: 'Anular pago', tono: 'peligro' }))) return;
    setOcupado(true); setError('');
    try {
      setD(await api.post<PagosDeSalon>(`/plataforma/pagos/${anulando.id}/anular`, { motivo: anulando.motivo.trim() }));
      setAnulando(null); onCambio();
    } catch (err) { setError((err as Error).message); } finally { setOcupado(false); }
  };

  if (!d) return error ? <p className="text-[0.75rem] text-rose-600">{error}</p> : <div className="flex items-center gap-2 text-[0.75rem] text-slate-500 dark:text-neutral-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Pagos…</div>;
  const lista = verTodos ? d.pagos : d.pagos.slice(0, 3);
  const otraMoneda = form && form.moneda !== 'USD';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 pt-2">
        <div className="text-[0.75rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">Pagos</div>
        {!form && <button type="button" onClick={abrir} className="text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--primary)] text-white cursor-pointer"><Plus className="w-3.5 h-3.5" /> Registrar pago</button>}
      </div>

      {form && (
        <form onSubmit={registrar} className="rounded-2xl border border-[var(--primary)]/50 bg-white dark:bg-neutral-900 p-3 space-y-2.5">
          <div className="flex justify-between items-center">
            <b className="text-[0.875rem]">Pago de {nombre}</b>
            <button type="button" onClick={() => setForm(null)} aria-label="Cancelar" className="cursor-pointer"><X className="w-4 h-4 text-slate-400 dark:text-neutral-500" /></button>
          </div>
          <div className="grid gap-2">
            <label className="space-y-1 block"><span className={ETIQUETA}>Cuánto pagó</span>
              <div className="flex gap-1.5">
                <select value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })} aria-label="Moneda" className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]">
                  <option value="DOP">RD$</option><option value="USD">US$</option>
                </select>
                <CampoNumero valor={form.monto} onCambio={(n) => setForm({ ...form, monto: n })} decimales={2} aria-label="Monto" className={CAMPO} />
              </div></label>
            <label className="space-y-1 block"><span className={ETIQUETA}>Cómo pagó</span>
              <select value={form.medio} onChange={(e) => setForm({ ...form, medio: e.target.value as MedioPago })} className={CAMPO}>
                {MEDIOS_PAGO.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select></label>
            <label className="space-y-1 block"><span className={ETIQUETA}>Día que cobraste</span>
              <input type="date" required max={hoy()} value={form.cobradoEn} onChange={(e) => setForm({ ...form, cobradoEn: e.target.value })} className={CAMPO} /></label>
            <label className="space-y-1 block"><span className={ETIQUETA}>Queda pagado hasta</span>
              <input type="date" required value={form.cubreHasta} onChange={(e) => setForm({ ...form, cubreHasta: e.target.value })} className={CAMPO} /></label>
            <label className="space-y-1 block"><span className={ETIQUETA}>Lo que se quedó el banco <span className="font-normal text-slate-400 dark:text-neutral-500">(si hubo)</span></span>
              <CampoNumero valor={form.comisionMedio} onCambio={(n) => setForm({ ...form, comisionMedio: n })} decimales={2} aria-label="Comisión del banco" className={CAMPO} placeholder="0" /></label>
            <label className="space-y-1 block"><span className={ETIQUETA}>Referencia <span className="font-normal text-slate-400 dark:text-neutral-500">(n.º de transferencia)</span></span>
              <input maxLength={120} value={form.referencia} onChange={(e) => setForm({ ...form, referencia: e.target.value })} className={CAMPO} /></label>
            {otraMoneda && (
              <label className="space-y-1 block"><span className={ETIQUETA}>Tasa del día <span className="font-normal text-slate-400 dark:text-neutral-500">(vacío: la de Plataforma, RD$ {d.tasaDolar} por dólar)</span></span>
                <CampoNumero valor={form.tasaUsd} onCambio={(n) => setForm({ ...form, tasaUsd: n })} decimales={4} aria-label="Pesos por dólar" className={CAMPO} placeholder={String(d.tasaDolar)} /></label>
            )}
            <label className="space-y-1 block"><span className={ETIQUETA}>Nota</span>
              <input maxLength={500} value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} className={CAMPO} placeholder="Opcional" /></label>
          </div>
          {error && <p className="text-[0.75rem] font-semibold text-rose-600" role="alert">{error}</p>}
          <div className="space-y-1.5">
            <button type="submit" disabled={ocupado} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
              {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />} Registrar
            </button>
            <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Un pago no se borra ni se cambia. Si te equivocas, el super admin lo anula con el motivo.</p>
          </div>
        </form>
      )}

      {d.pagos.length === 0 && !form && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Todavía no hay pagos registrados. Al registrar uno, «Pagado hasta» se mueve solo.</p>}
      <ul className="space-y-1.5">
        {lista.map((p) => {
          const texto = `${dinero(p.montoCent, p.moneda)} del ${diaCorto(p.cobradoEn)}`;
          const anulado = p.estado === 'anulado';
          return (
            <li key={p.id} className={`rounded-xl border border-slate-200 dark:border-neutral-800 px-3 py-2 text-[0.75rem] text-slate-900 dark:text-neutral-100 ${anulado ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <b className={`text-[0.8125rem] ${anulado ? 'line-through' : ''}`}>{dinero(p.montoCent, p.moneda)}</b>
                <span className="text-slate-500 dark:text-neutral-400">{nombreMedio(p.medio)} · {diaCorto(p.cobradoEn)}</span>
                {anulado && <span className={`${PILDORA} bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300`}>Anulado</span>}
                {esSuperAdmin && !anulado && anulando?.id !== p.id && (
                  <button type="button" onClick={() => { setError(''); setAnulando({ id: p.id, texto, motivo: '' }); }} className="ml-auto text-slate-400 dark:text-neutral-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer"><Ban className="w-3.5 h-3.5" /> Anular</button>
                )}
              </div>
              <p className="text-slate-500 dark:text-neutral-400">
                Cubre del {diaCorto(p.cubreDesde)} al {diaCorto(p.cubreHasta)}
                {p.comisionMedioCent > 0 && ` · el banco se quedó ${dinero(p.comisionMedioCent, p.moneda)}`}
                {p.moneda !== 'USD' && ` · tasa ${p.tasaUsd}`}
                {p.referencia && ` · ref. ${p.referencia}`}
                {p.registradoNombre && ` · lo registró ${p.registradoNombre}`}
              </p>
              {p.notas && <p className="text-slate-500 dark:text-neutral-400">{p.notas}</p>}
              {anulado && p.anuladoMotivo && <p className="text-rose-700 dark:text-rose-300">Anulado: {p.anuladoMotivo}</p>}
              {anulando?.id === p.id && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                  <input autoFocus maxLength={300} value={anulando.motivo} onChange={(e) => setAnulando({ ...anulando, motivo: e.target.value })} placeholder="¿Por qué se anula?" aria-label="Motivo" className={`${CAMPO} flex-1 min-w-[180px]`} />
                  <button type="button" disabled={ocupado} onClick={() => void confirmarAnular()} className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-60">Anular</button>
                  <button type="button" onClick={() => setAnulando(null)} className="px-2.5 py-1.5 rounded-lg text-slate-500 dark:text-neutral-400 font-semibold cursor-pointer">Cancelar</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {d.pagos.length > 3 && (
        <button type="button" onClick={() => setVerTodos(!verTodos)} className="text-[0.75rem] font-semibold text-[var(--primary)] flex items-center gap-1 cursor-pointer">
          {verTodos ? 'Ver menos' : `Ver los ${d.pagos.length}`} <ChevronDown className={`w-3.5 h-3.5 ${verTodos ? 'rotate-180' : ''}`} />
        </button>
      )}
      {!form && error && <p className="text-[0.75rem] font-semibold text-rose-600" role="alert">{error}</p>}
      {modalConfirmar}
    </div>
  );
};
