import React, { useEffect, useState } from 'react';
import { Landmark, LifeBuoy, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { numeroBonito, numeroSoporteCambiado } from '../../services/lineaSoporte';
import { IOSToggle } from '../ui/IOSToggle';
import { useConfirmar } from '../ui/ModalConfirmar';
import { AQuienContestaSoporte, ContactoElegido, ModoSoporte } from './AQuienContestaSoporte';

interface Cuenta { banco: string; tipo: string; numero: string; titular: string; documento: string; moneda: string }
interface Ajuste { numero: string; canalId: string | null; lalanContesta: boolean; contestarProspectos: boolean; aQuien: ModoSoporte; siempre: ContactoElegido[]; nunca: ContactoElegido[]; cuentas: Cuenta[]; nota: string }
interface Linea { id: string; nombre: string; salon: string; sede: string; coexistencia: boolean }
interface Datos { ajuste: Ajuste; lineas: Linea[] }

const CUENTA_NUEVA: Cuenta = { banco: '', tipo: 'Ahorros', numero: '', titular: '', documento: '', moneda: 'DOP' };
const CAMPO = 'mt-1 w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-sm font-normal';

/**
 * Plataforma → Soporte y pagos (solo super admin): el WhatsApp de soporte que
 * usa toda la app, cuál WhatsApp conectado es la línea donde Lalan contesta
 * como soporte, y las cuentas para pagar por transferencia que ven las dueñas
 * en «Tu plan → Cómo pagar» y que Lalan da por WhatsApp.
 */
export const SoportePagosPlataforma: React.FC<{ onAbrirNegocio?: (tenantId: string) => void }> = ({ onAbrirNegocio }) => {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [aj, setAj] = useState<Ajuste | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const { confirmar, modalConfirmar } = useConfirmar();

  useEffect(() => {
    api.get<Datos>('/plataforma/soporte-pagos')
      .then((d) => { setDatos(d); setAj(d.ajuste); })
      .catch((e) => setEstado({ ok: false, texto: (e as Error)?.message || 'No se pudo cargar' }));
  }, []);

  if (!aj || !datos) {
    return estado ? <p className="text-xs text-rose-600">{estado.texto}</p>
      : <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>;
  }

  const cambiar = (c: Partial<Ajuste>) => { setAj({ ...aj, ...c }); setEstado(null); };
  const cambiarCuenta = (i: number, c: Partial<Cuenta>) => cambiar({ cuentas: aj.cuentas.map((x, j) => (j === i ? { ...x, ...c } : x)) });
  const quitarCuenta = async (i: number) => {
    const c = aj.cuentas[i];
    if (c.numero && !(await confirmar({ titulo: '¿Quitar esta cuenta?', mensaje: `${c.banco || 'La cuenta'} ${c.numero} deja de verse en «Cómo pagar» cuando guardes.`, textoConfirmar: 'Quitar', tono: 'peligro' }))) return;
    cambiar({ cuentas: aj.cuentas.filter((_, j) => j !== i) });
  };
  const guardar = async () => {
    const incompleta = aj.cuentas.find((c) => !c.banco.trim() || !c.numero.trim());
    if (incompleta) { setEstado({ ok: false, texto: 'A cada cuenta le falta el banco o el número.' }); return; }
    setGuardando(true);
    try {
      const d = await api.put<Datos>('/plataforma/soporte-pagos', aj);
      setDatos(d); setAj(d.ajuste);
      numeroSoporteCambiado(d.ajuste.numero);
      setEstado({ ok: true, texto: 'Guardado. Las dueñas ya lo ven así.' });
    } catch (e) {
      setEstado({ ok: false, texto: (e as Error)?.message || 'No se pudo guardar' });
    } finally {
      setGuardando(false);
    }
  };
  const linea = datos.lineas.find((l) => l.id === aj.canalId) ?? null;

  return (
    <section className="space-y-4 text-slate-900 dark:text-neutral-100 dark:[color-scheme:dark]">
      {modalConfirmar}
      <header>
        <h3 className="text-base font-bold flex items-center gap-2"><LifeBuoy className="w-4 h-4" /> Soporte y pagos</h3>
        <p className="text-xs text-slate-500 dark:text-neutral-400">El WhatsApp al que las dueñas piden ayuda y mandan el comprobante, y las cuentas para pagar por transferencia. Lo ven en «Ayuda y soporte» (menú de su cuenta) y en Ajustes → Tu plan → Cómo pagar.</p>
      </header>

      <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 space-y-3">
        <label className="block text-[0.75rem] font-bold">WhatsApp de soporte
          <input type="tel" inputMode="tel" value={aj.numero} onChange={(e) => cambiar({ numero: e.target.value })} maxLength={20} className={CAMPO} placeholder="18092299444" />
          <span className="block mt-1 text-[0.6875rem] font-normal text-slate-500">Se ve como {numeroBonito(aj.numero.replace(/\D/g, '').length === 10 ? `1${aj.numero.replace(/\D/g, '')}` : aj.numero) || '…'}. Con el código del país.</span>
        </label>

        <label className="block text-[0.75rem] font-bold">Línea donde Lalan contesta como soporte
          <select value={aj.canalId ?? ''} onChange={(e) => cambiar({ canalId: e.target.value || null })} className={CAMPO}>
            <option value="">Ninguna (Lalan no contesta como soporte)</option>
            {datos.lineas.map((l) => <option key={l.id} value={l.id}>{l.nombre} · {l.salon}{l.sede ? ` (${l.sede})` : ''}{l.coexistencia ? ' · en la app del teléfono' : ''}</option>)}
          </select>
          <span className="block mt-1 text-[0.6875rem] font-normal text-slate-500">
            {linea
              ? <>Lo que una dueña o su equipo escriba a ese número lo contesta Lalan como soporte: sabe su plan, cuánto lleva y hasta cuándo pagó. Te pasa pagos, cambios de plan, quejas y errores con un aviso que abre su salón aquí. Si contestas tú desde el teléfono, Lalan se calla 12 horas en ese chat. Abajo eliges a quién le contesta.</>
              : 'Elige el WhatsApp ya conectado que es el de soporte (el número de arriba).'}
          </span>
        </label>

        {linea && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[0.8125rem] font-bold">Lalan contesta en la línea de soporte</p><p className="text-[0.6875rem] text-slate-500">Apagado: Lalan no contesta a nadie en ese número; los mensajes te llegan solo a ti.</p></div>
              <IOSToggle checked={aj.lalanContesta} onChange={(v) => cambiar({ lalanContesta: v })} ariaLabel="Lalan contesta en la línea de soporte" />
            </div>
            {aj.lalanContesta && (
              <AQuienContestaSoporte
                aQuien={aj.aQuien} siempre={aj.siempre} nunca={aj.nunca}
                onGuardado={(a) => setAj((x) => (x ? { ...x, ...a, contestarProspectos: a.aQuien === 'clientes_y_nuevos' } : x))}
                onAbrirNegocio={onAbrirNegocio}
              />
            )}
          </>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[0.8125rem] font-bold flex items-center gap-1.5"><Landmark className="w-4 h-4 text-[var(--primary)]" /> Cuentas para transferir</p>
          {aj.cuentas.length < 6 && (
            <button type="button" onClick={() => cambiar({ cuentas: [...aj.cuentas, { ...CUENTA_NUEVA }] })} className="text-xs font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Agregar cuenta
            </button>
          )}
        </div>
        {aj.cuentas.length === 0 && <p className="text-xs text-slate-500">Sin cuentas, la dueña ve «Pedir los datos para pagar» y Lalan te pasa la charla.</p>}
        {aj.cuentas.map((c, i) => (
          <div key={i} className="grid sm:grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800/50">
            <label className="text-[0.75rem] font-bold">Banco<input value={c.banco} onChange={(e) => cambiarCuenta(i, { banco: e.target.value })} maxLength={60} className={CAMPO} placeholder="Banreservas" /></label>
            <label className="text-[0.75rem] font-bold">Tipo de cuenta<input value={c.tipo} onChange={(e) => cambiarCuenta(i, { tipo: e.target.value })} maxLength={30} className={CAMPO} placeholder="Ahorros" /></label>
            <label className="text-[0.75rem] font-bold">Moneda
              <select value={c.moneda} onChange={(e) => cambiarCuenta(i, { moneda: e.target.value })} className={CAMPO}>
                <option value="DOP">Pesos (DOP)</option>
                <option value="USD">Dólares (USD)</option>
              </select>
            </label>
            <label className="text-[0.75rem] font-bold">Número de cuenta<input value={c.numero} onChange={(e) => cambiarCuenta(i, { numero: e.target.value })} maxLength={40} inputMode="numeric" className={CAMPO} /></label>
            <label className="text-[0.75rem] font-bold">A nombre de<input value={c.titular} onChange={(e) => cambiarCuenta(i, { titular: e.target.value })} maxLength={100} className={CAMPO} /></label>
            <div className="flex items-end gap-2">
              <label className="flex-1 text-[0.75rem] font-bold">Cédula o RNC<input value={c.documento} onChange={(e) => cambiarCuenta(i, { documento: e.target.value })} maxLength={30} className={CAMPO} /></label>
              <button type="button" onClick={() => void quitarCuenta(i)} aria-label="Quitar esta cuenta" className="mb-0.5 p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        <label className="block text-[0.75rem] font-bold">Nota al pagar (opcional)
          <textarea value={aj.nota} onChange={(e) => cambiar({ nota: e.target.value })} maxLength={400} rows={2} className={CAMPO} placeholder="Pon el nombre de tu salón en el concepto de la transferencia." />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void guardar()} disabled={guardando} className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
          {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
        </button>
        {estado && <p className={`text-xs ${estado.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{estado.texto}</p>}
      </div>
    </section>
  );
};
