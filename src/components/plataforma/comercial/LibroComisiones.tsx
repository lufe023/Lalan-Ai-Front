import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Loader2, Lock, Plus, Receipt, X } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import { CampoNumero } from '../../ui/CampoNumero';
import { useConfirmar } from '../../ui/ModalConfirmar';
import { dinero, MEDIOS_PAGO, moverMes, nombreMedio, nombreMes, type MedioPago } from './pagos';

const TARJETA = 'rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 p-3';
const CAMPO = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
const ETIQUETA = 'text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300';
const PILDORA = 'px-2 py-0.5 rounded-full text-[0.6875rem] font-bold';

type Quien = 'mantenimiento' | 'lalan' | 'equipo' | 'embajador';
interface Linea { quien: Quien; concepto: string; montoCent: number; equipoId?: string | null; embajadorId?: string | null }
interface Salon { tenantId: string; nombre: string; mes: string; equipo: { id: string; nombre: string } | null; cobradoCent: number; lineas: Linea[]; ajuste: boolean }
interface Mes {
  mes: string; mesActual: string; tasaDolar: number; cerrado: boolean; cerradoEn?: string; sePuedeCerrar?: boolean; porQueNo?: string | null;
  nombres: { equipos: Record<string, string>; embajadores: Record<string, string> };
  totales: { cobradoCent: number; mantenimientoCent: number; lalanCent: number; equiposCent: number; embajadoresCent: number; diferenciaCent: number };
  salones: Salon[]; absorbe: Linea[]; avisos: { tipo: string; id: string; texto: string }[];
}
interface Fila {
  tipo: 'equipo' | 'embajador'; id: string; nombre: string; equipo: string | null; moneda: string;
  ganadoCent: number; pagadoCent: number; saldoCent: number; disponibleCent: number; enEsperaCent: number; aPagarCent: number; firmeEl: string | null;
}
interface ReglasPago { diasFirme: number; minimoCent: number }
interface Estados { tasaDolar: number; lista: Fila[]; lalan: { parteCent: number; mantenimientoCent: number } | null; reglas: ReglasPago }
interface Detalle {
  lineas: { id: string; mes: string; mesOrigen: string; tipo: string; concepto: string; montoCent: number; salon: { id: string; nombre: string } | null }[];
  pagos: { id: string; montoCent: number; moneda: string; tasa: number; montoDopCent: number; medio: string; referencia: string | null; pagadoEn: string; estado: string; anuladoMotivo: string | null; registradoNombre: string | null }[];
}

const pesos = (c: number) => dinero(c, 'DOP');
const CONCEPTO: Record<string, string> = { soporte: 'por dar soporte', ia: 'IA', voz: 'voz', llamadas: 'llamadas', banco: 'banco', servidores: 'servidores y demás', comision: 'comisión', parte: 'parte', absorbe: 'lo pone Lalan' };
const diaCorto = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Santo_Domingo' });
const hoy = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);

/** Un salón en el mes: a quién le toca cuánto */
const Reparto: React.FC<{ s: Salon; nombres: Mes['nombres'] }> = ({ s, nombres }) => {
  const mant = s.lineas.filter((l) => l.quien === 'mantenimiento');
  const otros = s.lineas.filter((l) => l.quien !== 'mantenimiento');
  const quien = (l: Linea) => l.quien === 'lalan' ? 'Lalan' : l.quien === 'equipo' ? nombres.equipos[l.equipoId ?? ''] ?? 'Equipo' : nombres.embajadores[l.embajadorId ?? ''] ?? 'Embajador';
  const mantCent = mant.reduce((n, l) => n + l.montoCent, 0);
  return (
    <li className={TARJETA}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <b className="text-[0.875rem]">{s.nombre}</b>
        {s.equipo && <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">{s.equipo.nombre}</span>}
        {s.ajuste && <span className={`${PILDORA} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200`}>Ajuste de {nombreMes(s.mes).toLowerCase()}</span>}
        <span className="ml-auto text-[0.8125rem] font-bold tabular-nums">{s.cobradoCent ? `Cobrado ${pesos(s.cobradoCent)}` : 'No pagó'}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5 text-[0.75rem]">
        {mantCent !== 0 && (
          <span className={`${PILDORA} bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-200`} title={mant.map((l) => `${CONCEPTO[l.concepto] ?? l.concepto} ${pesos(l.montoCent)}`).join(' · ')}>
            Mantenimiento {pesos(mantCent)}
          </span>
        )}
        {otros.map((l, i) => (
          <span key={i} className={`${PILDORA} ${l.montoCent < 0 ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200' : l.quien === 'embajador' ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200' : l.quien === 'equipo' ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200' : 'bg-[var(--primary)]/10 text-[var(--primary)]'}`}>
            {quien(l)}{l.quien === 'embajador' ? ' (comisión)' : l.concepto === 'soporte' ? ' (soporte)' : ''} {pesos(l.montoCent)}
          </span>
        ))}
      </div>
      {mantCent !== 0 && <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 mt-1">{mant.map((l) => `${CONCEPTO[l.concepto] ?? l.concepto} ${pesos(l.montoCent)}`).join(' · ')}</p>}
    </li>
  );
};

/** Pagarle a un equipo o embajador lo que tiene ganado (solo el super admin) */
const FormPagar: React.FC<{ f: Fila; tasa: number; onListo: (d: Detalle) => void; onCancelar: () => void }> = ({ f, tasa, onListo, onCancelar }) => {
  // Lo que toca: lo firme (si no llega al mínimo, igual se propone lo firme)
  const base = f.aPagarCent || f.disponibleCent;
  const sugerido = f.moneda === 'USD' ? Math.round(base / tasa) / 100 : base / 100;
  const [v, setV] = useState({ monto: sugerido > 0 ? sugerido : null as number | null, moneda: f.moneda, tasa: null as number | null, medio: 'transferencia' as MedioPago, referencia: '', pagadoEn: hoy(), notas: '' });
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enPesos = v.monto ? Math.round(v.monto * 100 * (v.moneda === 'DOP' ? 1 : v.tasa ?? tasa)) : 0;
  const adelanto = enPesos > f.disponibleCent;
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.monto) { setError('Escribe cuánto le pagaste.'); return; }
    setOcupado(true); setError('');
    try {
      onListo(await api.post<Detalle>('/plataforma/comisiones/pagos', {
        [f.tipo === 'equipo' ? 'equipoId' : 'embajadorId']: f.id, monto: v.monto, moneda: v.moneda, tasa: v.moneda === 'DOP' ? undefined : v.tasa ?? undefined,
        medio: v.medio, referencia: v.referencia.trim() || undefined, pagadoEn: new Date(`${v.pagadoEn}T12:00:00-04:00`).toISOString(), notas: v.notas.trim() || undefined,
      }));
    } catch (err) { setError((err as Error).message); } finally { setOcupado(false); }
  };
  return (
    <form onSubmit={enviar} className="rounded-xl border border-[var(--primary)]/50 p-3 space-y-2">
      <div className="flex justify-between items-center"><b className="text-[0.8125rem]">Pagarle a {f.nombre}</b>
        <button type="button" onClick={onCancelar} aria-label="Cancelar" className="cursor-pointer"><X className="w-4 h-4 text-slate-400 dark:text-neutral-500" /></button></div>
      <div className="grid sm:grid-cols-3 gap-2">
        <label className="space-y-1 block"><span className={ETIQUETA}>Cuánto</span>
          <div className="flex gap-1.5">
            <select value={v.moneda} onChange={(e) => setV({ ...v, moneda: e.target.value })} aria-label="Moneda" className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem]">
              <option value="DOP">RD$</option><option value="USD">US$</option>
            </select>
            <CampoNumero valor={v.monto} onCambio={(n) => setV({ ...v, monto: n })} decimales={2} aria-label="Monto" className={CAMPO} />
          </div></label>
        <label className="space-y-1 block"><span className={ETIQUETA}>Cómo</span>
          <select value={v.medio} onChange={(e) => setV({ ...v, medio: e.target.value as MedioPago })} className={CAMPO}>
            {MEDIOS_PAGO.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select></label>
        <label className="space-y-1 block"><span className={ETIQUETA}>Día</span>
          <input type="date" required max={hoy()} value={v.pagadoEn} onChange={(e) => setV({ ...v, pagadoEn: e.target.value })} className={CAMPO} /></label>
        {v.moneda !== 'DOP' && (
          <label className="space-y-1 block"><span className={ETIQUETA}>Pesos por dólar <span className="font-normal text-slate-400 dark:text-neutral-500">(vacío: {tasa})</span></span>
            <CampoNumero valor={v.tasa} onCambio={(n) => setV({ ...v, tasa: n })} decimales={4} aria-label="Pesos por dólar" className={CAMPO} placeholder={String(tasa)} /></label>
        )}
        <label className="space-y-1 block sm:col-span-2"><span className={ETIQUETA}>Referencia</span>
          <input maxLength={120} value={v.referencia} onChange={(e) => setV({ ...v, referencia: e.target.value })} className={CAMPO} placeholder="N.º de transferencia" /></label>
      </div>
      {adelanto && (
        <p className="text-[0.75rem] text-amber-700 dark:text-amber-300 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          Le estás adelantando: firme solo hay {pesos(f.disponibleCent)}. Si algún salón devuelve su pago, se le descuenta de lo próximo.</p>
      )}
      {error && <p className="text-[0.75rem] font-semibold text-rose-600" role="alert">{error}</p>}
      <button type="submit" disabled={ocupado} className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
        {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />} Registrar pago
      </button>
    </form>
  );
};

/** Una fila del estado de cuenta, que se abre con su detalle */
const FilaEstado: React.FC<{ f: Fila; tasa: number; esSuperAdmin: boolean; onCambio: () => void }> = ({ f, tasa, esSuperAdmin, onCambio }) => {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState<Detalle | null>(null);
  const [pagar, setPagar] = useState(false);
  const [anulando, setAnulando] = useState<{ id: string; motivo: string } | null>(null);
  const { confirmar, modalConfirmar } = useConfirmar();
  const cargar = useCallback(async () => { setD(await api.get<Detalle>(`/plataforma/comisiones/estados/${f.tipo}/${f.id}`)); }, [f.tipo, f.id]);
  useEffect(() => { if (abierto && !d) void cargar(); }, [abierto, d, cargar]);
  const anular = async () => {
    if (!anulando || anulando.motivo.trim().length < 3) return;
    if (!(await confirmar({ titulo: '¿Anular este pago de comisión?', mensaje: 'Queda en la lista tachado, con el motivo, y lo pagado vuelve al saldo.', textoConfirmar: 'Anular pago', tono: 'peligro' }))) return;
    setD(await api.post<Detalle>(`/plataforma/comisiones/pagos/${anulando.id}/anular`, { motivo: anulando.motivo.trim() }));
    setAnulando(null); onCambio();
  };
  const porMes = d ? [...new Set(d.lineas.map((l) => l.mes))] : [];
  return (
    <li className={TARJETA}>
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="w-full text-left flex items-center gap-2 cursor-pointer">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <b className="text-[0.875rem]">{f.nombre}</b>
            <span className={`${PILDORA} bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300`}>{f.tipo === 'equipo' ? 'Equipo' : 'Embajador'}</span>
            {f.equipo && <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">{f.equipo}</span>}
          </div>
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Ganado {pesos(f.ganadoCent)} · pagado {pesos(f.pagadoCent)}{f.moneda === 'USD' ? ' · cobra en US$' : ''}</p>
          {f.saldoCent > 0 && (
            <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
              Firme {pesos(f.disponibleCent)}{f.enEsperaCent > 0 ? ` · espera ${pesos(f.enEsperaCent)}${f.firmeEl ? ` hasta el ${diaCorto(f.firmeEl)}` : ''}` : ''}
              {f.disponibleCent > 0 && !f.aPagarCent ? ' · no llega al mínimo' : ''}
            </p>
          )}
        </div>
        <span className={`ml-auto text-right text-[0.875rem] font-bold tabular-nums ${f.saldoCent < 0 ? 'text-rose-600' : f.aPagarCent > 0 ? 'text-emerald-600' : 'text-slate-500 dark:text-neutral-400'}`}>
          {f.saldoCent === 0 ? 'Al día' : f.saldoCent < 0 ? `Debe ${pesos(-f.saldoCent)}` : f.aPagarCent > 0 ? `Toca pagar ${pesos(f.aPagarCent)}` : `Se le debe ${pesos(f.saldoCent)}`}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && (
        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-neutral-800 space-y-2 text-[0.75rem]">
          {!d && <div className="flex items-center gap-2 text-slate-500 dark:text-neutral-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…</div>}
          {esSuperAdmin && !pagar && f.saldoCent > 0 && (
            <button type="button" onClick={() => setPagar(true)} className="text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--primary)] text-white cursor-pointer"><Plus className="w-3.5 h-3.5" /> Registrar pago</button>
          )}
          {pagar && <FormPagar f={f} tasa={tasa} onCancelar={() => setPagar(false)} onListo={(x) => { setD(x); setPagar(false); onCambio(); }} />}
          {d && porMes.length === 0 && <p className="text-slate-500 dark:text-neutral-400">Todavía no tiene nada en meses cerrados.</p>}
          {porMes.map((m) => {
            const ls = d!.lineas.filter((l) => l.mes === m);
            return (
              <div key={m}>
                <div className="font-bold">{nombreMes(m)} · {pesos(ls.reduce((n, l) => n + l.montoCent, 0))}</div>
                <ul className="text-slate-600 dark:text-neutral-300">
                  {ls.map((l) => <li key={l.id}>{l.salon?.nombre ?? 'Cierre del mes'}{l.mesOrigen !== l.mes ? ` (ajuste de ${nombreMes(l.mesOrigen).toLowerCase()})` : ''}: {CONCEPTO[l.concepto] ?? l.concepto} {pesos(l.montoCent)}</li>)}
                </ul>
              </div>
            );
          })}
          {d && d.pagos.length > 0 && (
            <div>
              <div className="font-bold">Pagos</div>
              <ul className="space-y-1">
                {d.pagos.map((p) => (
                  <li key={p.id} className={p.estado === 'anulado' ? 'opacity-60' : ''}>
                    <span className={p.estado === 'anulado' ? 'line-through' : 'font-semibold'}>{dinero(p.montoCent, p.moneda)}</span>
                    <span className="text-slate-500 dark:text-neutral-400"> · {nombreMedio(p.medio)} · {diaCorto(p.pagadoEn)}{p.moneda !== 'DOP' ? ` · ${pesos(p.montoDopCent)}` : ''}{p.referencia ? ` · ref. ${p.referencia}` : ''}</span>
                    {p.estado === 'anulado' && <span className="text-rose-600"> · Anulado: {p.anuladoMotivo}</span>}
                    {esSuperAdmin && p.estado !== 'anulado' && anulando?.id !== p.id && (
                      <button type="button" onClick={() => setAnulando({ id: p.id, motivo: '' })} className="ml-2 text-slate-400 dark:text-neutral-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"><Ban className="w-3 h-3" /> Anular</button>
                    )}
                    {anulando?.id === p.id && (
                      <span className="flex flex-wrap gap-1.5 pt-1">
                        <input autoFocus maxLength={300} value={anulando.motivo} onChange={(e) => setAnulando({ ...anulando, motivo: e.target.value })} placeholder="¿Por qué se anula?" aria-label="Motivo" className={`${CAMPO} flex-1 min-w-[180px]`} />
                        <button type="button" onClick={() => void anular()} className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer">Anular</button>
                        <button type="button" onClick={() => setAnulando(null)} className="px-2.5 py-1.5 rounded-lg text-slate-500 dark:text-neutral-400 font-semibold cursor-pointer">Cancelar</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {modalConfirmar}
    </li>
  );
};

/** Cuándo se paga: lo de un mes queda firme unos días después y se paga desde un mínimo */
const Reglas: React.FC<{ r: ReglasPago; editable: boolean; onCambio: () => void }> = ({ r, editable, onCambio }) => {
  const { showToast } = useApp();
  const [editar, setEditar] = useState<{ dias: number | null; minimo: number | null } | null>(null);
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editar) return;
    try { await api.put('/plataforma/comisiones/reglas', { diasFirme: editar.dias ?? 0, minimo: editar.minimo ?? 0 }); setEditar(null); onCambio(); }
    catch (err) { showToast('No se pudo guardar', (err as Error).message, 'warning'); }
  };
  if (editar) {
    return (
      <form onSubmit={guardar} className={`${TARJETA} grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end`}>
        <label className="space-y-1 block"><span className={ETIQUETA}>Días para que quede firme</span>
          <CampoNumero valor={editar.dias} onCambio={(n) => setEditar({ ...editar, dias: n })} decimales={0} aria-label="Días para que quede firme" className={CAMPO} /></label>
        <label className="space-y-1 block"><span className={ETIQUETA}>Pago mínimo (RD$)</span>
          <CampoNumero valor={editar.minimo} onCambio={(n) => setEditar({ ...editar, minimo: n })} decimales={2} aria-label="Pago mínimo" className={CAMPO} /></label>
        <div className="flex gap-1.5">
          <button type="submit" className="px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold cursor-pointer">Guardar</button>
          <button type="button" onClick={() => setEditar(null)} className="px-3 py-2 rounded-xl text-[0.75rem] font-bold text-slate-500 dark:text-neutral-400 cursor-pointer">Cancelar</button>
        </div>
      </form>
    );
  }
  return (
    <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">
      Lo de cada mes queda firme {r.diasFirme} días después de que termina, y se paga desde {pesos(r.minimoCent)}; lo que no llega espera al mes siguiente.
      {editable && <button type="button" onClick={() => setEditar({ dias: r.diasFirme, minimo: r.minimoCent / 100 })} className="ml-1.5 font-bold text-[var(--primary)] cursor-pointer">Cambiar</button>}
    </p>
  );
};

/**
 * Comercial → Comisiones: el reparto de cada mes (borrador hasta cerrarlo),
 * el cierre que lo congela y los estados de cuenta con sus pagos.
 */
export const LibroComisiones: React.FC = () => {
  const { esSuperAdmin } = usePuedeEquipo();
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [mes, setMes] = useState<string | null>(null);
  const [d, setD] = useState<Mes | null>(null);
  const [estados, setEstados] = useState<Estados | null>(null);
  const [error, setError] = useState('');
  const [cerrando, setCerrando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [m, e] = await Promise.all([
        api.get<Mes>(`/plataforma/comisiones/mes${mes ? `?mes=${mes}` : ''}`),
        api.get<Estados>('/plataforma/comisiones/estados'),
      ]);
      setD(m); setEstados(e);
      if (!mes) setMes(m.mesActual > m.mes ? m.mes : moverMes(m.mes, -1));
    } catch (err) { setError((err as Error).message); }
  }, [mes]);
  useEffect(() => { void cargar(); }, [cargar]);

  const cerrar = async () => {
    if (!d) return;
    if (!(await confirmar({
      titulo: `¿Cerrar ${nombreMes(d.mes).toLowerCase()}?`,
      mensaje: `Se guarda este reparto para siempre: ${pesos(d.totales.cobradoCent)} cobrados, ${pesos(d.totales.embajadoresCent)} para embajadores y ${pesos(d.totales.equiposCent)} para equipos. Lo que cambie después entra como ajuste en el mes siguiente.`,
      textoConfirmar: 'Cerrar el mes',
    }))) return;
    setCerrando(true);
    try { await api.post('/plataforma/comisiones/cerrar', { mes: d.mes }); showToast('Mes cerrado', `${nombreMes(d.mes)} quedó guardado y cuadra al centavo.`, 'success'); await cargar(); }
    catch (err) { setError((err as Error).message); } finally { setCerrando(false); }
  };

  if (!d || !mes) return error ? <p className="text-[0.8125rem] font-semibold text-rose-600">{error}</p> : <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-neutral-400"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>;
  const t = d.totales;
  const cifras: [string, number][] = [['Cobrado', t.cobradoCent], ['Mantenimiento', t.mantenimientoCent], ['Lalan', t.lalanCent], ['Equipos', t.equiposCent], ['Embajadores', t.embajadoresCent]];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior" className="p-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
        <b className="text-[0.9375rem] min-w-[9rem] text-center text-slate-900 dark:text-neutral-100">{nombreMes(mes)}</b>
        <button type="button" disabled={mes >= d.mesActual} onClick={() => setMes(moverMes(mes, 1))} aria-label="Mes siguiente" className="p-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 cursor-pointer disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
        {d.cerrado
          ? <span className={`${PILDORA} bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 flex items-center gap-1`}><Lock className="w-3 h-3" /> Cerrado{d.cerradoEn ? ` el ${diaCorto(d.cerradoEn)}` : ''}</span>
          : <span className={`${PILDORA} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200`}>Borrador: cambia hasta cerrarlo</span>}
        {esSuperAdmin && !d.cerrado && (
          <button type="button" disabled={!d.sePuedeCerrar || cerrando || t.diferenciaCent !== 0} title={d.porQueNo ?? undefined} onClick={() => void cerrar()}
            className="ml-auto px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-[0.8125rem] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            {cerrando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />} Cerrar el mes
          </button>
        )}
      </div>
      {!d.cerrado && d.porQueNo && esSuperAdmin && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{d.porQueNo}</p>}
      {error && <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {cifras.map(([k, n]) => (
          <div key={k} className={TARJETA}>
            <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">{k}</div>
            <div className={`text-[1rem] font-bold tabular-nums ${n < 0 ? 'text-rose-600' : ''}`}>{pesos(n)}</div>
          </div>
        ))}
      </div>
      <p className={`text-[0.75rem] flex items-center gap-1.5 ${t.diferenciaCent === 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600'}`}>
        {t.diferenciaCent === 0 ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
        {t.diferenciaCent === 0 ? 'Cuadra al centavo: lo repartido es igual a lo cobrado.' : `No cuadra por ${pesos(t.diferenciaCent)}.`}
        <span className="text-slate-500 dark:text-neutral-400">Pesos a RD$ {d.tasaDolar} por dólar.</span>
      </p>

      {d.avisos.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-[0.75rem] text-amber-800 dark:text-amber-200 space-y-0.5">
          {d.avisos.map((a) => <p key={a.id} className="flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {a.texto} Fírmalo en Equipos o Embajadores.</p>)}
        </div>
      )}

      {d.salones.length === 0 && <div className={`${TARJETA} text-center py-6 text-sm text-slate-500 dark:text-neutral-400`}>Nada que repartir este mes.</div>}
      <ul className="space-y-1.5">{d.salones.map((s) => <Reparto key={`${s.mes}-${s.tenantId}`} s={s} nombres={d.nombres} />)}</ul>
      {d.absorbe.some((l) => l.quien === 'equipo') && (
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
          {d.absorbe.filter((l) => l.quien === 'equipo').map((l) => `${d.nombres.equipos[l.equipoId ?? ''] ?? 'Un equipo'} quedaba en negativo: Lalan pone ${pesos(l.montoCent)} para que no quede debiendo.`).join(' ')}
        </p>
      )}

      <div className="pt-2 space-y-2">
        <div className="text-[0.75rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">Estados de cuenta (meses cerrados)</div>
        {estados?.reglas && <Reglas r={estados.reglas} editable={esSuperAdmin} onCambio={() => void cargar()} />}
        {estados?.lalan && (
          <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">Lalan lleva {pesos(estados.lalan.parteCent)} de ganancia y {pesos(estados.lalan.mantenimientoCent)} para pagar el mantenimiento.</p>
        )}
        {estados?.lista.length === 0 && <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Todavía no hay equipos ni embajadores con comisiones.</p>}
        <ul className="space-y-1.5">
          {estados?.lista.map((f) => <FilaEstado key={`${f.tipo}-${f.id}`} f={f} tasa={estados.tasaDolar} esSuperAdmin={esSuperAdmin} onCambio={() => void cargar()} />)}
        </ul>
      </div>
      {modalConfirmar}
    </div>
  );
};
