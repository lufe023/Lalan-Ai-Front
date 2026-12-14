import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Info, Loader2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { api } from '../../../services/api';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import { CampoNumero } from '../../ui/CampoNumero';
import { dinero, enPesos, moverMes, nombreMes, type CostoSalon, type CostosDelMes, type FacturaPlataforma } from './pagos';

const TARJETA = 'rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 p-3';
const CAMPO = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
const ETIQUETA = 'text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300';
const BOTON = 'text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 cursor-pointer';

/** Los costos de un salón en una línea, sin los que están en cero */
const Desglose: React.FC<{ s: CostoSalon; tasa: number }> = ({ s, tasa }) => {
  const partes = [
    ['IA', s.iaUsdCent], ['voz', s.vozUsdCent], ['llamadas', s.llamadasUsdCent], ['banco', s.medioUsdCent], ['servidores y demás', s.compartidoUsdCent],
  ].filter(([, n]) => (n as number) > 0) as [string, number][];
  if (!partes.length) return <span>Sin costos este mes</span>;
  return <span>{partes.map(([k, n]) => `${k} ${enPesos(n, tasa)}`).join(' · ')}</span>;
};

/** Las facturas que pagó Lalan ese mes (servidores, dominio…). Solo el super admin */
const Facturas: React.FC<{ mes: string; onCambio: () => void }> = ({ mes, onCambio }) => {
  const [lista, setLista] = useState<FacturaPlataforma[] | null>(null);
  const [form, setForm] = useState<null | { proveedor: string; concepto: string; monto: number | null; moneda: string; tasaUsd: number | null }>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(async () => {
    try { setLista(await api.get<FacturaPlataforma[]>(`/plataforma/pagos/facturas?mes=${mes}`)); } catch (e) { setError((e as Error).message); }
  }, [mes]);
  useEffect(() => { void cargar(); }, [cargar]);
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form?.monto) { setError('Escribe el monto de la factura.'); return; }
    setError('');
    try {
      setLista(await api.post<FacturaPlataforma[]>('/plataforma/pagos/facturas', {
        mes, proveedor: form.proveedor.trim(), concepto: form.concepto.trim() || undefined, monto: form.monto, moneda: form.moneda,
        tasaUsd: form.moneda === 'USD' ? undefined : form.tasaUsd ?? undefined,
      }));
      setForm(null); onCambio();
    } catch (err) { setError((err as Error).message); }
  };
  const alternar = async (id: string) => {
    try { setLista(await api.post<FacturaPlataforma[]>(`/plataforma/pagos/facturas/${id}/anular`, {})); onCambio(); } catch (err) { setError((err as Error).message); }
  };
  return (
    <div className={`${TARJETA} space-y-2`}>
      <div className="flex items-center justify-between gap-2">
        <b className="text-[0.875rem] flex items-center gap-1.5"><FileText className="w-4 h-4 text-[var(--primary)]" /> Facturas de {nombreMes(mes).toLowerCase()}</b>
        {!form && <button type="button" onClick={() => setForm({ proveedor: '', concepto: '', monto: null, moneda: 'USD', tasaUsd: null })} className={BOTON}><Plus className="w-3.5 h-3.5" /> Agregar factura</button>}
      </div>
      <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Lo que paga Lalan para funcionar (Railway, Cloudflare, Brevo, n8n, dominio…). Se reparte en partes iguales entre los salones que pagaron ese mes.</p>
      {form && (
        <form onSubmit={guardar} className="grid sm:grid-cols-[1fr_1fr_auto_auto] gap-2 items-end">
          <label className="space-y-1 block"><span className={ETIQUETA}>De quién</span>
            <input required minLength={2} maxLength={60} list="proveedores-plataforma" value={form.proveedor} onChange={(e) => setForm({ ...form, proveedor: e.target.value })} className={CAMPO} placeholder="Railway" />
            <datalist id="proveedores-plataforma">{['Railway', 'Cloudflare', 'Brevo', 'n8n', 'Dominio', 'OpenRouter'].map((p) => <option key={p} value={p} />)}</datalist></label>
          <label className="space-y-1 block"><span className={ETIQUETA}>Concepto <span className="font-normal text-slate-400 dark:text-neutral-500">(opcional)</span></span>
            <input maxLength={200} value={form.concepto} onChange={(e) => setForm({ ...form, concepto: e.target.value })} className={CAMPO} placeholder="Plan Hobby" /></label>
          <label className="space-y-1 block"><span className={ETIQUETA}>Monto</span>
            <div className="flex gap-1.5">
              <select value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value })} aria-label="Moneda" className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]">
                <option value="USD">US$</option><option value="DOP">RD$</option>
              </select>
              <CampoNumero valor={form.monto} onCambio={(n) => setForm({ ...form, monto: n })} decimales={2} aria-label="Monto" className="w-28 px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]" />
            </div></label>
          <div className="flex gap-1.5">
            <button type="submit" className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold cursor-pointer">Guardar</button>
            <button type="button" onClick={() => setForm(null)} aria-label="Cancelar" className="px-2 py-2 rounded-xl text-slate-500 dark:text-neutral-400 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </form>
      )}
      {error && <p className="text-[0.75rem] font-semibold text-rose-600" role="alert">{error}</p>}
      {lista?.length === 0 && !form && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Sin facturas este mes.</p>}
      <ul className="divide-y divide-slate-100 dark:divide-neutral-800">
        {lista?.map((f) => (
          <li key={f.id} className={`py-1.5 flex items-center gap-2 text-[0.75rem] ${f.anulada ? 'opacity-50' : ''}`}>
            <b className={f.anulada ? 'line-through' : ''}>{f.proveedor}</b>
            {f.concepto && <span className="text-slate-500 dark:text-neutral-400 truncate">{f.concepto}</span>}
            <span className="ml-auto font-semibold tabular-nums">{dinero(f.montoCent, f.moneda)}</span>
            <button type="button" onClick={() => void alternar(f.id)} title={f.anulada ? 'Volver a contarla' : 'No contarla (queda tachada)'} aria-label={f.anulada ? 'Volver a contarla' : 'No contarla'} className="p-1 rounded-lg text-slate-400 dark:text-neutral-500 hover:text-rose-600 cursor-pointer">
              {f.anulada ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

/**
 * Comercial → Pagos y costos: por mes, lo que pagó cada salón, lo que costó
 * (IA, voz, llamadas, banco y su parte de las facturas) y lo que queda. En
 * pesos con la tasa de Plataforma. El equipo ve solo sus salones.
 */
export const PagosYCostos: React.FC<{ onAbrirNegocio?: (id: string) => void }> = ({ onAbrirNegocio }) => {
  const { esSuperAdmin } = usePuedeEquipo();
  const [mes, setMes] = useState<string | null>(null);
  const [d, setD] = useState<CostosDelMes | null>(null);
  const [error, setError] = useState('');
  const [precioLlamada, setPrecioLlamada] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api.get<CostosDelMes>(`/plataforma/pagos/costos${mes ? `?mes=${mes}` : ''}`);
      setD(r); if (!mes) setMes(r.mes); setPrecioLlamada(r.llamadaMinutoUsd);
    } catch (e) { setError((e as Error).message); }
  }, [mes]);
  useEffect(() => { void cargar(); }, [cargar]);

  const guardarPrecio = async () => {
    try { await api.put('/plataforma/pagos/ajustes', { llamadaMinutoUsd: precioLlamada ?? 0 }); void cargar(); } catch (e) { setError((e as Error).message); }
  };

  if (!d || !mes) return error ? <p className="text-[0.8125rem] font-semibold text-rose-600">{error}</p> : <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-neutral-400"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>;
  const t = d.tasaDolar;
  const cifras: [string, number, string][] = [
    ['Cobrado', d.totales.cobradoUsdCent, ''],
    ['Costó', d.totales.costoUsdCent, ''],
    ['Queda', d.totales.quedaUsdCent, d.totales.quedaUsdCent < 0 ? 'text-rose-600' : 'text-emerald-600'],
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior" className="p-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
        <b className="text-[0.9375rem] min-w-[9rem] text-center text-slate-900 dark:text-neutral-100">{nombreMes(mes)}</b>
        <button type="button" disabled={mes >= d.mesActual} onClick={() => setMes(moverMes(mes, 1))} aria-label="Mes siguiente" className="p-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 cursor-pointer disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
        <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 ml-auto">En pesos a RD$ {t} por dólar (Plataforma → Lalan)</span>
      </div>
      {error && <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>}

      <div className="grid grid-cols-3 gap-2">
        {cifras.map(([k, n, color]) => (
          <div key={k} className={TARJETA}>
            <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">{k}</div>
            <div className={`text-[1.0625rem] font-bold tabular-nums ${color}`}>{enPesos(n, t)}</div>
          </div>
        ))}
      </div>
      <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>Facturas del mes: {enPesos(d.facturasUsdCent, t)}, repartidas entre {d.salonesQuePagaron} {d.salonesQuePagaron === 1 ? 'salón que pagó' : 'salones que pagaron'}. Las plantillas pagadas de Meta todavía no entran aquí.</span>
      </p>

      {d.salones.length === 0 && <div className={`${TARJETA} text-center py-6 text-sm text-slate-500 dark:text-neutral-400`}>Nada este mes: ningún pago ni gasto.</div>}
      <ul className="space-y-1.5">
        {d.salones.map((s) => (
          <li key={s.tenantId} className={TARJETA}>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <button type="button" disabled={!onAbrirNegocio} onClick={() => onAbrirNegocio?.(s.tenantId)} className="font-bold text-[0.875rem] text-left hover:text-[var(--primary)] cursor-pointer disabled:cursor-default">{s.nombre}</button>
              {(s.equipo || s.embajador) && <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">{[s.embajador, s.equipo].filter(Boolean).join(' · ')}</span>}
              <span className={`ml-auto font-bold tabular-nums text-[0.875rem] ${s.quedaUsdCent < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>Queda {enPesos(s.quedaUsdCent, t)}</span>
            </div>
            <div className="text-[0.75rem] text-slate-600 dark:text-neutral-300">
              {s.pagos ? <>Pagó {s.cobrado.map((c) => dinero(c.cent, c.moneda)).join(' + ')}</> : <span className="text-amber-700 dark:text-amber-300">No pagó este mes</span>}
              {' · '}Costó {enPesos(s.costoUsdCent, t)}
            </div>
            <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400"><Desglose s={s} tasa={t} /></div>
          </li>
        ))}
      </ul>

      {esSuperAdmin && (
        <>
          <Facturas mes={mes} onCambio={() => void cargar()} />
          <div className={`${TARJETA} flex flex-wrap items-end gap-2`}>
            <label className="space-y-1 block"><span className={ETIQUETA}>Lo que cuesta un minuto de llamada (US$)</span>
              <CampoNumero valor={precioLlamada} onCambio={setPrecioLlamada} decimales={4} conMiles={false} aria-label="Dólares por minuto de llamada" className="w-28 px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]" /></label>
            {precioLlamada !== d.llamadaMinutoUsd && <button type="button" onClick={() => void guardarPrecio()} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold cursor-pointer">Guardar</button>}
            <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 basis-full">Mira el precio en tu cuenta de Twilio. La IA y la voz salen solas de lo que ya anota Lalan.</p>
          </div>
        </>
      )}
    </div>
  );
};
