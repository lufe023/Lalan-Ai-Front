import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bot, Loader2, Mic, RotateCcw, Save } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { IOSModal } from '../../ui/IOSModal';
import { IOSToggle } from '../../ui/IOSToggle';
import { useConfirmar } from '../../ui/ModalConfirmar';
import { AjusteVentas, DatosAjuste } from './tipos';

const CAMPO = 'mt-1 w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-sm font-normal';

/**
 * La vendedora de Lalan: si escribe sola o con tu aprobación, para quién
 * trabaja, tus horarios de demo, el modelo de IA y la guía de ventas.
 * La guía es confidencial: solo la ve el super admin.
 */
export const VendedoraAjustes: React.FC<{ abierto: boolean; onCerrar: () => void }> = ({ abierto, onCerrar }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [datos, setDatos] = useState<DatosAjuste | null>(null);
  const [aj, setAj] = useState<AjusteVentas | null>(null);
  const [guia, setGuia] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    api.get<DatosAjuste>('/plataforma/prospectos/ajuste')
      .then((d) => { setDatos(d); setAj(d.ajuste); setGuia(d.guiaEnUso); })
      .catch((e) => showToast('No se pudo cargar', (e as Error)?.message || '', 'warning'));
  }, [abierto, showToast]);

  const guardar = async (cambios?: Partial<AjusteVentas>) => {
    if (!aj) return;
    setGuardando(true);
    try {
      const d = await api.put<DatosAjuste>('/plataforma/prospectos/ajuste', { ...aj, guia, ...cambios });
      setDatos(d); setAj(d.ajuste); setGuia(d.guiaEnUso);
      showToast('Guardado', 'La vendedora ya trabaja así.', 'success');
    } catch (e) {
      showToast('No se pudo guardar', (e as Error)?.message || '', 'warning');
    } finally { setGuardando(false); }
  };

  const escribeSola = async (v: boolean) => {
    if (!aj) return;
    if (v && !(await confirmar({ titulo: '¿Que escriba sola?', mensaje: 'La vendedora manda sus mensajes sin esperar tu toque. Te sigue avisando cuando necesite que entres tú. Puedes volver a apagarlo cuando quieras.', textoConfirmar: 'Que escriba sola' }))) return;
    setAj({ ...aj, escribeSola: v });
    await guardar({ escribeSola: v });
  };

  const volverALaDeLalan = async () => {
    if (!(await confirmar({ titulo: '¿Volver a la guía de Lalan?', mensaje: 'Se borra lo que cambiaste en la guía y la vendedora usa la que viene con Lalan.', textoConfirmar: 'Volver a la de Lalan', tono: 'peligro' }))) return;
    await guardar({ guia: '' });
  };

  return (
    <IOSModal isOpen={abierto} onClose={onCerrar} title="La vendedora" subtitle="Cómo sigue los chats de tus prospectos" forma="ventana" id="vendedora-ajustes">
      {modalConfirmar}
      {!aj || !datos ? <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div> : (
        <div className="space-y-3 text-slate-900 dark:text-neutral-100">
          {(!datos.lineaLista || !datos.hayIa) && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-3 text-xs flex gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <div>
                {!datos.lineaLista && <p>Falta elegir la línea de soporte (Plataforma → Soporte y pagos): la vendedora escribe por ese WhatsApp.</p>}
                {!datos.hayIa && <p>Falta OPENROUTER_API_KEY en el servidor.</p>}
              </div>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-[0.8125rem] font-bold flex items-center gap-1.5"><Bot className="w-4 h-4 text-[var(--primary)]" /> Escribe sola</p>
              <p className="text-[0.6875rem] text-slate-500">{aj.escribeSola ? 'Manda sus mensajes sin esperar. Te avisa cuando necesita que entres tú.' : 'Cada mensaje suyo te llega como aviso y sale cuando tocas «Enviar».'}</p>
            </div>
            <IOSToggle checked={aj.escribeSola} disabled={guardando} onChange={(v) => void escribeSola(v)} ariaLabel="La vendedora escribe sola" />
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[0.8125rem] font-bold flex items-center gap-1.5"><Mic className="w-4 h-4 text-[var(--primary)]" /> Notas de voz</p>
                <p className="text-[0.6875rem] text-slate-500">La vendedora manda nota de voz cuando le hablan con nota de voz o cuando suena mejor hablado. Los precios, fechas y horas van detrás por escrito.</p>
              </div>
              <IOSToggle checked={aj.notasDeVoz} disabled={guardando} onChange={(v) => setAj({ ...aj, notasDeVoz: v })} ariaLabel="Notas de voz" />
            </div>
            {aj.notasDeVoz && (
              <>
                <label className="block text-[0.75rem] font-bold">La voz
                  <select value={aj.vozAzure} onChange={(e) => setAj({ ...aj, vozAzure: e.target.value })} className={CAMPO}>
                    {datos.voces.map((v) => <option key={v} value={v}>{v.replace(/Neural$/, '').replace(/^es-(\w\w)-/, (_m, p: string) => `${p} · `)}</option>)}
                  </select>
                </label>
                {!datos.hayAzure && <p className="text-[0.6875rem] text-amber-600">La voz de Azure todavía no está activa (faltan AZURE_SPEECH_KEY y AZURE_SPEECH_REGION en el servidor). Mientras tanto todo sale en texto, sin que hagas nada.</p>}
              </>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <label className="text-[0.75rem] font-bold">A quién asiste<input value={aj.firma} onChange={(e) => setAj({ ...aj, firma: e.target.value })} maxLength={60} className={CAMPO} placeholder="Luis" />
              <span className="block mt-1 text-[0.6875rem] font-normal text-slate-500">Si le preguntan, dice: «Soy una IA que asiste a {aj.firma || 'Luis'}; somos un equipo…». Nunca niega ser IA.</span>
            </label>
            <label className="text-[0.75rem] font-bold">Cuándo puedes dar demos<input value={aj.horarios} onChange={(e) => setAj({ ...aj, horarios: e.target.value })} maxLength={300} className={CAMPO} placeholder="martes y jueves de 3 a 6 pm" />
              <span className="block mt-1 text-[0.6875rem] font-normal text-slate-500">Ofrece dos de estos horarios y te pasa el chat para que confirmes.</span>
            </label>
            <label className="text-[0.75rem] font-bold sm:col-span-2">Modelo de IA (OpenRouter)<input value={aj.modelo} onChange={(e) => setAj({ ...aj, modelo: e.target.value })} maxLength={100} className={CAMPO} placeholder={datos.modeloPorDefecto} />
              <span className="block mt-1 text-[0.6875rem] font-normal text-slate-500">Por defecto {datos.modeloPorDefecto}. Se paga con la clave de OpenRouter de Lalan; puedes cambiarlo sin tocar el código.</span>
            </label>
          </div>
          <label className="block text-[0.75rem] font-bold">Guía de ventas {datos.guiaDeLalan && <span className="font-normal text-slate-500">(la de Lalan)</span>}
            <textarea value={guia} onChange={(e) => setGuia(e.target.value)} rows={14} maxLength={60000} className={`${CAMPO} font-mono text-xs`} />
            <span className="block mt-1 text-[0.6875rem] font-normal text-slate-500">Confidencial: solo la ves tú. Las reglas fijas (honestidad, nada de enlaces, ventana de 24 h) van siempre por encima y no se quitan desde aquí. {guia.length.toLocaleString('es-DO')} letras.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void guardar()} disabled={guardando} className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
            </button>
            {!datos.guiaDeLalan && (
              <button type="button" onClick={() => void volverALaDeLalan()} disabled={guardando} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 text-sm font-bold flex items-center gap-1.5 cursor-pointer"><RotateCcw className="w-4 h-4" /> Volver a la de Lalan</button>
            )}
          </div>
        </div>
      )}
    </IOSModal>
  );
};
