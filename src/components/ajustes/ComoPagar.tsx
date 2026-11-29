import React, { useEffect, useState } from 'react';
import { Check, Copy, Landmark, MessageCircle } from 'lucide-react';
import { api } from '../../services/api';
import { waSoporte } from '../../services/lineaSoporte';

interface Cuenta { banco: string; tipo: string; numero: string; titular: string; documento: string; moneda: string }
interface Monto { monto: number; moneda: string }
interface DatosPago {
  numero: string;
  bonito: string;
  cuentas: Cuenta[];
  nota: string;
  plan: string | null;
  precio: Monto | null;
  porCobrar: Monto | null;
  pagadoHasta: string | null;
  promoHasta: string | null;
  textoComprobante: string;
}

const dinero = (m: Monto) => `${m.monto.toLocaleString('es-DO', { maximumFractionDigits: 2 })} ${m.moneda === 'DOP' ? 'pesos' : m.moneda}`;
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Tu plan → Cómo pagar: las cuentas para transferir (se copian con un
 * toque), cuánto es, hasta cuándo está pagado y el botón que manda el
 * comprobante al WhatsApp de soporte con el salón y el monto ya escritos.
 * Ahí lo recibe Lalan y se lo pasa al equipo para confirmarlo.
 */
export const ComoPagar: React.FC = () => {
  const [datos, setDatos] = useState<DatosPago | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  useEffect(() => { api.get<DatosPago>('/soporte/pagar').then(setDatos).catch(() => setDatos(null)); }, []);
  if (!datos) return null;

  const copiar = async (clave: string, texto: string) => {
    try { await navigator.clipboard.writeText(texto); setCopiado(clave); setTimeout(() => setCopiado(null), 2000); } catch { /* sin portapapeles: el número se ve escrito */ }
  };
  const vencido = datos.pagadoHasta ? new Date(datos.pagadoHasta).getTime() < Date.now() : false;

  return (
    <div id="como-pagar" className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800/60 space-y-2.5">
      <div className="flex items-center gap-2">
        <Landmark className="w-4 h-4 text-[var(--primary)] shrink-0" />
        <p className="text-[0.8125rem] font-bold text-slate-800 dark:text-neutral-100">Cómo pagar</p>
      </div>
      <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">
        Por transferencia.
        {datos.precio && <> Tu {datos.plan ?? 'plan'} es <b>{dinero(datos.precio)}</b> al mes{datos.porCobrar ? <> y tienes <b>{dinero(datos.porCobrar)}</b> de respuestas adelantadas por pagar</> : null}.</>}
        {datos.pagadoHasta && <> {vencido ? <span className="text-orange-600 font-semibold">Estaba pagado hasta el {fecha(datos.pagadoHasta)}.</span> : <>Está pagado hasta el <b>{fecha(datos.pagadoHasta)}</b>.</>}</>}
        {!datos.pagadoHasta && datos.promoHasta && <> Tu promoción dura hasta el <b>{fecha(datos.promoHasta)}</b>.</>}
      </p>

      {datos.cuentas.length > 0 ? (
        <ul className="space-y-1.5">
          {datos.cuentas.map((c, i) => (
            <li key={`${c.banco}-${c.numero}`} className="p-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 flex items-start gap-2">
              <div className="flex-1 min-w-0 text-[0.75rem] text-slate-600 dark:text-neutral-300">
                <p className="font-bold text-slate-800 dark:text-neutral-100">{c.banco}{c.tipo ? ` · ${c.tipo}` : ''} · {c.moneda}</p>
                <p className="font-mono text-[0.8125rem] text-slate-900 dark:text-white break-all">{c.numero}</p>
                {(c.titular || c.documento) && <p>{c.titular}{c.documento ? ` · ${c.documento}` : ''}</p>}
              </div>
              <button type="button" onClick={() => void copiar(`c${i}`, c.numero)} aria-label={`Copiar la cuenta de ${c.banco}`}
                className="shrink-0 min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-neutral-800 text-[0.75rem] font-bold text-slate-700 dark:text-neutral-200 flex items-center gap-1 cursor-pointer hover:text-[var(--primary)]">
                {copiado === `c${i}` ? <><Check className="w-3.5 h-3.5 text-emerald-500" /> Copiada</> : <><Copy className="w-3.5 h-3.5" /> Copiar</>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Escríbenos y te pasamos los datos de la cuenta al momento.</p>
      )}
      {datos.nota && <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300">{datos.nota}</p>}

      <div className="flex flex-wrap gap-1.5">
        {datos.cuentas.length > 0 ? (
          <a href={waSoporte(datos.textoComprobante, datos.numero)} target="_blank" rel="noopener" data-medir="Tu plan: Ya pagué"
            className="min-h-[40px] px-3 rounded-lg bg-[var(--primary)] text-white text-[0.75rem] font-bold flex items-center gap-1.5">
            <MessageCircle className="w-4 h-4" /> Ya pagué, mandar comprobante
          </a>
        ) : (
          <a href={waSoporte('Hola, quiero pagar mi plan de Lalan por transferencia. ¿Me pasas los datos de la cuenta?', datos.numero)} target="_blank" rel="noopener"
            className="min-h-[40px] px-3 rounded-lg bg-[var(--primary)] text-white text-[0.75rem] font-bold flex items-center gap-1.5">
            <MessageCircle className="w-4 h-4" /> Pedir los datos para pagar
          </a>
        )}
      </div>
      <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Te abre WhatsApp con el mensaje escrito. Lalan lo recibe al momento y, cuando el equipo ve el pago en el banco, te llega «Tu pago quedó confirmado».</p>
    </div>
  );
};
