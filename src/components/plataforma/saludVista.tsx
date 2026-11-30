import React from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, ExternalLink, XCircle } from 'lucide-react';
import { horaDe } from '../../utils/hora';

export type Estado = 'ok' | 'aviso' | 'caido' | 'sin_configurar';

/** Un tipo de fallo de n8n: mismo flujo, nodo y error */
export interface FalloN8n {
  flujo: string | null; nodo: string; mensaje: string; codigo: string | null; veces: number; ultima: string;
  ejecuciones: { id: string; url: string; fecha: string }[];
}
export interface CuentaSinSalon { canal: string; cuenta: string; veces: number; mensajes: number; primera: string; ultima: string }
export interface DatosSalud { n8n?: FalloN8n[]; cuentas?: CuentaSinSalon[] }

export const VISTA: Record<Estado, { texto: string; icono: React.FC<{ className?: string }>; clase: string; borde: string }> = {
  ok: { texto: 'Bien', icono: CheckCircle2, clase: 'text-emerald-600 dark:text-emerald-400', borde: 'border-emerald-200 dark:border-emerald-900/60' },
  aviso: { texto: 'Atención', icono: AlertTriangle, clase: 'text-amber-600 dark:text-amber-400', borde: 'border-amber-300 dark:border-amber-800' },
  caido: { texto: 'Caído', icono: XCircle, clase: 'text-rose-600 dark:text-rose-400', borde: 'border-rose-300 dark:border-rose-800' },
  sin_configurar: { texto: 'Sin configurar', icono: CircleDashed, clase: 'text-slate-400', borde: 'border-slate-200 dark:border-neutral-800' },
};

const CANAL: Record<string, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

/** Qué nodo de n8n falló, con qué error, cuántas veces, y el enlace a cada ejecución */
export const FallosN8n: React.FC<{ fallos: FalloN8n[]; max?: number }> = ({ fallos, max }) => (
  <ul className="space-y-1.5">
    {fallos.slice(0, max ?? fallos.length).map((f, i) => (
      <li key={i} className="rounded-xl bg-slate-50 dark:bg-neutral-800/60 px-2.5 py-2 text-[0.75rem] space-y-1">
        <p className="text-slate-800 dark:text-neutral-100">
          <b>{f.nodo}</b>{f.flujo ? <span className="text-slate-500"> · {f.flujo}</span> : null}
          <span className="text-slate-500"> · {f.veces} {f.veces === 1 ? 'vez' : 'veces'}, la última a las {horaDe(f.ultima)}</span>
        </p>
        <p className="font-mono text-[0.6875rem] text-rose-700 dark:text-rose-300 break-words">{f.mensaje}</p>
        {f.ejecuciones.length > 0 && (
          <p className="flex flex-wrap gap-x-3 gap-y-0.5">
            {f.ejecuciones.map((e) => (
              <a key={e.id} href={e.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-bold text-[var(--primary)] hover:underline">
                Ejecución de las {horaDe(e.fecha)} <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </p>
        )}
      </li>
    ))}
    {max && fallos.length > max && <li className="text-[0.6875rem] text-slate-500">y {fallos.length - max} {fallos.length - max === 1 ? 'causa más' : 'causas más'} (en el historial)</li>}
  </ul>
);

/** Las cuentas de Meta que mandan cosas sin estar conectadas a un salón */
export const CuentasSinSalon: React.FC<{ cuentas: CuentaSinSalon[] }> = ({ cuentas }) => (
  <ul className="space-y-1">
    {cuentas.map((c) => (
      <li key={`${c.canal}:${c.cuenta}`} className="rounded-xl bg-slate-50 dark:bg-neutral-800/60 px-2.5 py-1.5 text-[0.75rem]">
        <b>{CANAL[c.canal] ?? c.canal}</b> <span className="font-mono">{c.cuenta}</span>
        <span className="text-slate-500"> · {c.mensajes} {c.mensajes === 1 ? 'mensaje' : 'mensajes'} de personas, {c.veces} en total · último a las {horaDe(c.ultima)}</span>
      </li>
    ))}
  </ul>
);
