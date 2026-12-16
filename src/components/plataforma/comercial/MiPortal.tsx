import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, ChevronDown, Copy, Loader2, Megaphone, Receipt, Store, Wallet } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { dinero, nombreMedio, nombreMes } from './pagos';
import { enlaceDe, pct, venceTexto } from './tipos';

const TARJETA = 'rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-slate-900 dark:text-neutral-100 p-3';
const PILDORA = 'px-2 py-0.5 rounded-full text-[0.6875rem] font-bold';
const TITULO = 'text-[0.75rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400';
const SUAVE = 'text-slate-500 dark:text-neutral-400';

export interface Cuenta {
  ganadoCent: number; pagadoCent: number; saldoCent: number; disponibleCent: number; enEsperaCent: number; aPagarCent: number; firmeEl: string | null;
}
export interface ReglasPago { diasFirme: number; minimoCent: number }
interface MesGanado { mes: string; ganadoCent: number; cerrado: boolean }
interface PagoRecibido { id: string; pagadoEn: string; montoCent: number; moneda: string; montoDopCent: number; medio: string; referencia: string | null }
interface SalonBase { id: string; nombre: string; plan: string | null; alDia: boolean; pagadoHasta: string | null; activo: boolean; ganadoCent: number; estimadoCent: number }

interface PortalEmbajador {
  tipo: 'embajador'; id: string; nombre: string; codigo: string; equipo: { id: string; nombre: string } | null;
  contrato: { version: number; moneda: string; vigenteDesde: string; vence?: string | null; diasParaVencer?: number | null; comision: { tipo: 'porcentaje' | 'fijo'; bp: number; montoCent: number; meses: number | null } | null } | null;
  cuenta: Cuenta; meses: MesGanado[]; pagos: PagoRecibido[];
  salones: (SalonBase & { desde: string; hasta: string | null; sigue: boolean; mesesQueQuedan: number | null; pagos: { fecha: string; montoCent: number; moneda: string }[] })[];
}
interface PortalEquipo {
  tipo: 'equipo'; id: string; nombre: string;
  contrato: { version: number; moneda: string; vigenteDesde: string; vence?: string | null; diasParaVencer?: number | null; parteLalanBp: number; soporte: { cobra: boolean; bp: number }; diferencia: { planGratis: string; promociones: string }; topeEmbajadorBp: number } | null;
  cuenta: Cuenta; meses: MesGanado[]; pagos: PagoRecibido[];
  salones: (SalonBase & { comoSoporte: boolean; embajador: { id: string; nombre: string } | null })[];
  embajadores: { id: string; nombre: string; codigo: string; salones: number; cuenta: Cuenta }[];
}
type Portal = PortalEmbajador | PortalEquipo;

const pesos = (c: number) => dinero(c, 'DOP');
const dia = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Santo_Domingo' });

/** Lo que dice su contrato, en una frase */
function frase(p: Portal): string | null {
  if (!p.contrato) return null;
  if (p.tipo === 'embajador') {
    const k = p.contrato.comision;
    if (!k) return null;
    const cuanto = k.tipo === 'fijo' ? `${dinero(k.montoCent, p.contrato.moneda)} al mes por cada salón que pague` : `el ${pct(k.bp)} de lo que paga cada salón tuyo`;
    return `Ganas ${cuanto}, ${k.meses ? `durante sus primeros ${k.meses} meses` : 'mientras siga pagando'}.`;
  }
  const c = p.contrato;
  return `De lo que queda de tus salones después del mantenimiento (IA, servidores, banco), Lalan se queda el ${pct(c.parteLalanBp)} y tu equipo el ${pct(10_000 - c.parteLalanBp)}.`
    + (c.soporte.cobra ? ` De los salones que atiendes como soporte ganas el ${pct(c.soporte.bp)}.` : '');
}

/** Lo que le toca cobrar: lo firme, lo que espera y lo ya cobrado */
const Saldo: React.FC<{ c: Cuenta; reglas: ReglasPago; moneda: string | null }> = ({ c, reglas, moneda }) => {
  const cifras: { titulo: string; valor: number; nota?: string; fuerte?: boolean }[] = [
    { titulo: 'Te toca cobrar', valor: c.aPagarCent, fuerte: true, nota: c.aPagarCent ? 'Ya está firme' : c.disponibleCent ? `Menos del mínimo (${pesos(reglas.minimoCent)}): pasa al mes siguiente` : 'Nada por ahora' },
    { titulo: 'En espera', valor: c.enEsperaCent, nota: c.firmeEl ? `Queda firme el ${dia(c.firmeEl)}` : undefined },
    { titulo: 'Ya cobraste', valor: c.pagadoCent },
    { titulo: 'Ganado en total', valor: c.ganadoCent, nota: 'Meses cerrados' },
  ];
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {cifras.map((x) => (
          <div key={x.titulo} className={`${TARJETA} ${x.fuerte && x.valor > 0 ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30' : ''}`}>
            <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">{x.titulo}</div>
            <div className={`text-[1.125rem] font-bold tabular-nums ${x.fuerte && x.valor > 0 ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>{pesos(x.valor)}</div>
            {x.nota && <div className={`text-[0.6875rem] ${SUAVE}`}>{x.nota}</div>}
          </div>
        ))}
      </div>
      <p className={`text-[0.6875rem] ${SUAVE}`}>
        Lo de cada mes queda firme {reglas.diasFirme} días después de que el mes termina y se paga desde {pesos(reglas.minimoCent)}.
        {moneda && moneda !== 'DOP' ? ` Cobras en ${moneda}: se convierte con la tasa del día en que se te paga.` : ''}
      </p>
    </div>
  );
};

const PillDia: React.FC<{ s: SalonBase }> = ({ s }) => (
  !s.activo
    ? <span className={`${PILDORA} bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400`}>Apagado</span>
    : s.alDia
      ? <span className={`${PILDORA} bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200`}>Al día</span>
      : <span className={`${PILDORA} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200`}>{s.pagadoHasta ? `Pagó hasta ${dia(s.pagadoHasta)}` : 'Sin pagar'}</span>
);

const Ganado: React.FC<{ s: SalonBase }> = ({ s }) => (
  <span className="ml-auto text-right">
    <span className="block text-[0.8125rem] font-bold tabular-nums">{pesos(s.ganadoCent)}</span>
    {s.estimadoCent !== 0 && <span className={`block text-[0.6875rem] ${SUAVE}`}>+{pesos(s.estimadoCent)} este mes</span>}
  </span>
);

/** Un salón del embajador, que se abre con lo que pagó */
const SalonEmbajador: React.FC<{ s: PortalEmbajador['salones'][number] }> = ({ s }) => {
  const [abierto, setAbierto] = useState(false);
  return (
    <li className={`${TARJETA} ${s.sigue ? '' : 'opacity-70'}`}>
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="w-full text-left flex items-start gap-2 cursor-pointer">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <b className="text-[0.875rem]">{s.nombre}</b>
            {s.plan && <span className={`text-[0.6875rem] ${SUAVE}`}>{s.plan}</span>}
            <PillDia s={s} />
          </div>
          <p className={`text-[0.6875rem] ${SUAVE}`}>
            {s.sigue ? `Tuyo desde ${dia(s.desde)}` : `Fue tuyo del ${dia(s.desde)} al ${dia(s.hasta!)}`}
            {s.mesesQueQuedan !== null && s.sigue ? ` · ${s.mesesQueQuedan ? `te quedan ${s.mesesQueQuedan} ${s.mesesQueQuedan === 1 ? 'mes' : 'meses'} de comisión` : 'ya cumplió tus meses de comisión'}` : ''}
          </p>
        </div>
        <Ganado s={s} />
        <ChevronDown className={`w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0 mt-0.5 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && (
        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-neutral-800 text-[0.75rem]">
          {s.pagos.length === 0 ? <p className={SUAVE}>Todavía no ha pagado desde que es tuyo.</p> : (
            <ul className="space-y-0.5">
              {s.pagos.map((p, i) => <li key={i} className="flex justify-between gap-2"><span className={SUAVE}>{dia(p.fecha)}</span><span className="font-semibold tabular-nums">{dinero(p.montoCent, p.moneda)}</span></li>)}
            </ul>
          )}
        </div>
      )}
    </li>
  );
};

const Meses: React.FC<{ meses: MesGanado[] }> = ({ meses }) => (
  <div className="space-y-1.5">
    <div className={TITULO}>Mes a mes</div>
    {meses.length === 0 ? <p className={`text-[0.75rem] ${SUAVE}`}>Todavía nada. Cuando un salón tuyo pague, aquí verás lo que te deja.</p> : (
      <ul className={`${TARJETA} divide-y divide-slate-100 dark:divide-neutral-800 py-1`}>
        {meses.map((m) => (
          <li key={`${m.mes}-${m.cerrado}`} className="flex items-center gap-2 py-1.5 text-[0.8125rem]">
            <span className="font-semibold">{nombreMes(m.mes)}</span>
            {m.cerrado
              ? <span className={`${PILDORA} bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 inline-flex items-center gap-1`}><CheckCircle2 className="w-3 h-3" /> Cerrado</span>
              : <span className={`${PILDORA} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200`}>Va así: puede cambiar</span>}
            <span className={`ml-auto font-bold tabular-nums ${m.ganadoCent < 0 ? 'text-rose-600' : ''}`}>{pesos(m.ganadoCent)}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

const Recibidos: React.FC<{ pagos: PagoRecibido[] }> = ({ pagos }) => (
  <div className="space-y-1.5">
    <div className={TITULO}>Lo que ya te pagaron</div>
    {pagos.length === 0 ? <p className={`text-[0.75rem] ${SUAVE}`}>Todavía ningún pago.</p> : (
      <ul className={`${TARJETA} divide-y divide-slate-100 dark:divide-neutral-800 py-1`}>
        {pagos.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-2 py-1.5 text-[0.8125rem]">
            <Receipt className="w-3.5 h-3.5 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
            <span>{dia(p.pagadoEn)}</span>
            <span className={`text-[0.75rem] ${SUAVE}`}>{nombreMedio(p.medio)}{p.referencia ? ` · ref. ${p.referencia}` : ''}</span>
            <span className="ml-auto font-bold tabular-nums">{dinero(p.montoCent, p.moneda)}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

const UnPortal: React.FC<{ p: Portal; reglas: ReglasPago; varios: boolean }> = ({ p, reglas, varios }) => {
  const { showToast } = useApp();
  const texto = frase(p);
  const copiar = async (enlace: string) => {
    try { await navigator.clipboard.writeText(enlace); showToast('Enlace copiado', enlace, 'success'); }
    catch { showToast('No se pudo copiar', enlace, 'warning'); }
  };
  const vivos = p.salones.filter((s) => (p.tipo === 'embajador' ? (s as PortalEmbajador['salones'][number]).sigue : true));
  return (
    <section className="space-y-3">
      <div className={`${TARJETA} space-y-1.5`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {p.tipo === 'embajador' ? <Megaphone className="w-4 h-4 text-[var(--primary)]" /> : <Wallet className="w-4 h-4 text-[var(--primary)]" />}
          <b className="text-[1rem]">{varios ? p.nombre : p.tipo === 'embajador' ? `Hola, ${p.nombre.split(' ')[0]}` : p.nombre}</b>
          <span className={`${PILDORA} bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300`}>{p.tipo === 'embajador' ? `Embajador${p.equipo ? ` · ${p.equipo.nombre}` : ''}` : 'Tu equipo'}</span>
        </div>
        {texto
          ? <p className="text-[0.8125rem] text-slate-700 dark:text-neutral-200">{texto} <span className={SUAVE}>Contrato v{p.contrato!.version}, desde {dia(p.contrato!.vigenteDesde)}{p.contrato!.vence ? `, vence el ${dia(p.contrato!.vence)}` : ''}.</span></p>
          : <p className="text-[0.8125rem] text-amber-700 dark:text-amber-300">Tu contrato todavía no está firmado. Hasta que el super admin lo firme no se cuenta comisión.</p>}
        {p.contrato?.diasParaVencer !== null && p.contrato?.diasParaVencer !== undefined && p.contrato.diasParaVencer <= 30 && (
          <p className={`text-[0.8125rem] font-semibold ${p.contrato.diasParaVencer <= 0 ? 'text-rose-600' : 'text-amber-700 dark:text-amber-300'}`} role="status">
            {p.contrato.diasParaVencer <= 0
              ? 'Tu contrato venció. Desde ese día no se cuenta comisión hasta que firmes la renovación con Lalan.'
              : `Tu contrato ${venceTexto(p.contrato.diasParaVencer)}. Habla con Lalan para renovarlo y seguir cobrando.`}
          </p>
        )}
        {p.tipo === 'embajador' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300">Tu enlace:</span>
            <code className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-neutral-800 text-[0.75rem] break-all">{enlaceDe(p.codigo)}</code>
            <button type="button" onClick={() => void copiar(enlaceDe(p.codigo))} className="text-[0.75rem] font-bold flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-neutral-800 cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copiar</button>
            <span className={`text-[0.6875rem] ${SUAVE} basis-full`}>El salón que entre por aquí y cree su cuenta queda contigo.</span>
          </div>
        )}
      </div>

      <Saldo c={p.cuenta} reglas={reglas} moneda={p.contrato?.moneda ?? null} />

      <div className="space-y-1.5">
        <div className={TITULO}>{p.tipo === 'embajador' ? `Tus salones (${vivos.length})` : `Salones (${p.salones.length})`}</div>
        {p.salones.length === 0 && (
          <div className={`${TARJETA} text-center py-6 space-y-1`}>
            <Store className="w-6 h-6 mx-auto text-[var(--primary)]" />
            <p className="text-[0.8125rem] font-semibold">Todavía no tienes salones.</p>
            {p.tipo === 'embajador' && <p className={`text-[0.75rem] ${SUAVE}`}>Comparte tu enlace con los salones que conozcas.</p>}
          </div>
        )}
        <ul className="space-y-1.5">
          {p.tipo === 'embajador'
            ? p.salones.map((s) => <SalonEmbajador key={s.id} s={s} />)
            : p.salones.map((s) => (
              <li key={s.id} className={`${TARJETA} flex items-start gap-2`}>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-[0.875rem]">{s.nombre}</b>
                    {s.plan && <span className={`text-[0.6875rem] ${SUAVE}`}>{s.plan}</span>}
                    <PillDia s={s} />
                    {s.comoSoporte && <span className={`${PILDORA} bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200`}>Lo atiendes como soporte</span>}
                  </div>
                  <p className={`text-[0.6875rem] ${SUAVE}`}>{s.comoSoporte ? 'No es de tu equipo' : s.embajador ? `Lo trajo ${s.embajador.nombre}` : 'Directo de tu equipo'}</p>
                </div>
                <Ganado s={s} />
              </li>
            ))}
        </ul>
      </div>

      {p.tipo === 'equipo' && (
        <div className="space-y-1.5">
          <div className={TITULO}>Tus embajadores ({p.embajadores.length})</div>
          {p.embajadores.length === 0 ? <p className={`text-[0.75rem] ${SUAVE}`}>Todavía no tienes embajadores. Agrégalos en Comercial → Embajadores.</p> : (
            <ul className={`${TARJETA} divide-y divide-slate-100 dark:divide-neutral-800 py-1`}>
              {p.embajadores.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-2 py-1.5 text-[0.8125rem]">
                  <b>{e.nombre}</b><code className={`text-[0.6875rem] ${SUAVE}`}>{e.codigo}</code>
                  <span className={`text-[0.75rem] ${SUAVE}`}>{e.salones} {e.salones === 1 ? 'salón' : 'salones'}</span>
                  <span className="ml-auto text-right">
                    <span className="block font-bold tabular-nums">{pesos(e.cuenta.ganadoCent)}</span>
                    <span className={`block text-[0.6875rem] ${SUAVE}`}>{e.cuenta.saldoCent > 0 ? `Se le debe ${pesos(e.cuenta.saldoCent)}` : 'Al día'}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Meses meses={p.meses} />
      <Recibidos pagos={p.pagos} />
    </section>
  );
};

/**
 * «Lo mío»: el portal del socio (su equipo) y del embajador. Solo lo suyo:
 * sus salones, lo que va ganando, lo que ya cobró y lo que le toca. El super
 * admin lo abre desde una ficha para verlo tal como lo ve esa persona.
 */
export const MiPortal: React.FC<{ ver?: { equipo: string } | { embajador: string } }> = ({ ver }) => {
  const [d, setD] = useState<{ portales: Portal[]; reglas?: ReglasPago } | null>(null);
  const [error, setError] = useState('');
  const consulta = ver ? `?${new URLSearchParams(ver as Record<string, string>)}` : '';
  useEffect(() => {
    setD(null); setError('');
    api.get<{ portales: Portal[]; reglas?: ReglasPago }>(`/plataforma/comisiones/portal${consulta}`).then(setD).catch((e) => setError((e as Error).message));
  }, [consulta]);
  if (error) return <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>;
  if (!d) return <div className={`flex items-center gap-2 text-sm ${SUAVE}`}><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>;
  if (!d.portales.length || !d.reglas) {
    return (
      <div className={`${TARJETA} text-center py-8 space-y-1`}>
        <CalendarClock className="w-6 h-6 mx-auto text-[var(--primary)]" />
        <p className="text-sm font-semibold">Todavía no hay nada tuyo aquí.</p>
        <p className={`text-[0.75rem] ${SUAVE}`}>Cuando el super admin te ponga al frente de un equipo o te haga embajador, aquí verás tus salones y lo que ganas.</p>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {d.portales.map((p) => <UnPortal key={`${p.tipo}-${p.id}`} p={p} reglas={d.reglas!} varios={d.portales.length > 1} />)}
    </div>
  );
};
