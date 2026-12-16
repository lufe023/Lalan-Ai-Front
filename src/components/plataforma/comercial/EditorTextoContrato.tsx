import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowDown, ArrowUp, FileText, Loader2, Lock, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { api, blobProtegido } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { BotonAtras } from '../../ui/BotonAtras';
import { useConfirmar } from '../../ui/ModalConfirmar';
import { Clausula, TextoContrato } from './tipos';

const CAMPO = 'w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white';
const BOTON = 'px-3 py-2 rounded-xl text-[0.8125rem] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer';
const ICONO = 'p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200 disabled:opacity-30 cursor-pointer';

/** En el editor, cada cláusula es un título y un texto; los párrafos se separan con una línea en blanco */
interface Editable { titulo: string; texto: string }
const aEditable = (c: Clausula[]): Editable[] => c.map((x) => ({ titulo: x.titulo, texto: x.parrafos.join('\n\n') }));
const aClausulas = (e: Editable[]): Clausula[] =>
  e.map((x) => ({ titulo: x.titulo.trim(), parrafos: x.texto.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) }))
    .filter((x) => x.titulo || x.parrafos.length);

/**
 * El texto del contrato, cláusula por cláusula. Sale lleno con los términos;
 * se puede cambiar todo escribiendo mientras es borrador. Firmado, solo se lee.
 */
export const EditorTextoContrato: React.FC<{ contratoId: string; onCerrar: () => void }> = ({ contratoId, onCerrar }) => {
  const { showToast } = useApp();
  const { confirmar, modalConfirmar } = useConfirmar();
  const [datos, setDatos] = useState<TextoContrato | null>(null);
  const [lista, setLista] = useState<Editable[]>([]);
  const [cambiado, setCambiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const ruta = `/plataforma/comercial/contratos/${contratoId}/texto`;

  const recibir = (t: TextoContrato) => { setDatos(t); setLista(aEditable(t.clausulas)); setCambiado(false); };
  useEffect(() => {
    api.get<TextoContrato>(ruta).then(recibir).catch((e) => setError((e as Error).message));
  }, [ruta]);

  const editar = (i: number, c: Partial<Editable>) => { setLista((l) => l.map((x, n) => (n === i ? { ...x, ...c } : x))); setCambiado(true); };
  const mover = (i: number, d: -1 | 1) => {
    setLista((l) => { const c = [...l]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });
    setCambiado(true);
  };
  const quitar = async (i: number) => {
    const t = lista[i].titulo || 'esta cláusula';
    if (!(await confirmar({ titulo: `¿Quitar «${t}»?`, mensaje: 'Sale del contrato. Si te arrepientes, «Volver al modelo» la trae de nuevo.', textoConfirmar: 'Quitar', tono: 'peligro' }))) return;
    setLista((l) => l.filter((_, n) => n !== i)); setCambiado(true);
  };

  const guardar = async (clausulas: Clausula[] | null) => {
    setOcupado(true); setError('');
    try {
      recibir(await api.put<TextoContrato>(ruta, { clausulas }));
      showToast(clausulas ? 'Texto guardado' : 'Volvió al modelo', 'El PDF ya sale así.', 'success');
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setOcupado(false); }
  };

  const volverAlModelo = async () => {
    if (!(await confirmar({ titulo: '¿Volver al modelo?', mensaje: 'Se pierde lo que escribiste y el texto sale otra vez de los términos del contrato.', textoConfirmar: 'Volver al modelo', tono: 'peligro' }))) return;
    await guardar(null);
  };

  const verPdf = async () => {
    if (cambiado && datos?.sePuedeEditar && !(await guardar(aClausulas(lista)))) return;
    try {
      const url = await blobProtegido(`/plataforma/comercial/contratos/${contratoId}/modelo`);
      const w = window.open(url, '_blank');
      if (!w) window.location.href = url;
    } catch (e) { setError((e as Error).message); }
  };

  const cerrar = async () => {
    if (cambiado && !(await confirmar({ titulo: '¿Salir sin guardar?', mensaje: 'Lo que cambiaste en el texto se pierde.', textoConfirmar: 'Salir', tono: 'peligro' }))) return;
    onCerrar();
  };

  const soloLeer = !datos?.sePuedeEditar;
  return createPortal(
    <>
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Texto del contrato" onClick={() => void cerrar()}>
      <div className="w-full sm:max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-neutral-950 p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <BotonAtras onVolver={() => void cerrar()} enDialogo />
          <div className="min-w-0">
            <b className="text-[0.9375rem] text-slate-900 dark:text-neutral-100">Texto del contrato</b>
            <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
              {soloLeer ? 'Firmado: el texto ya no se cambia.' : 'Sale lleno con los términos. Cambia lo que quieras; un párrafo nuevo, con una línea en blanco.'}
            </p>
          </div>
        </div>

        {!datos && !error && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>}
        {error && <p className="text-[0.8125rem] font-semibold text-rose-600" role="alert">{error}</p>}

        {datos?.desactualizado && !soloLeer && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 text-[0.8125rem] text-amber-800 dark:text-amber-200 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Cambiaste los términos después de editar el texto. Revisa que diga lo mismo (montos, fechas, porcentajes) o vuelve al modelo.</span>
          </div>
        )}

        <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">Es un modelo en palabras sencillas. Revísalo con un abogado antes de usarlo por primera vez.</p>

        {datos && (
          <ol className="space-y-3">
            {lista.map((c, i) => (
              <li key={i} className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[0.8125rem] font-bold text-slate-400 w-6 shrink-0">{i + 1}.</span>
                  {soloLeer
                    ? <b className="text-[0.875rem]">{c.titulo}</b>
                    : <input value={c.titulo} onChange={(e) => editar(i, { titulo: e.target.value })} maxLength={120} aria-label={`Título de la cláusula ${i + 1}`} className={`${CAMPO} font-bold`} />}
                  {!soloLeer && (
                    <div className="flex shrink-0">
                      <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir" className={ICONO}><ArrowUp className="w-4 h-4" /></button>
                      <button type="button" onClick={() => mover(i, 1)} disabled={i === lista.length - 1} aria-label="Bajar" className={ICONO}><ArrowDown className="w-4 h-4" /></button>
                      <button type="button" onClick={() => void quitar(i)} aria-label={`Quitar la cláusula ${i + 1}`} className={`${ICONO} hover:!text-rose-600`}><Trash2 className="w-4 h-4" /></button>
                    </div>
                  )}
                </div>
                {soloLeer
                  ? <div className="space-y-1.5 text-[0.8125rem] text-slate-700 dark:text-neutral-200">{c.texto.split(/\n\s*\n/).map((p, n) => <p key={n}>{p}</p>)}</div>
                  : <textarea value={c.texto} onChange={(e) => editar(i, { texto: e.target.value })} rows={Math.min(14, Math.max(2, Math.ceil(c.texto.length / 120) + c.texto.split(/\n\s*\n/).length))}
                    aria-label={`Texto de la cláusula ${i + 1}`} className={`${CAMPO} leading-relaxed`} />}
              </li>
            ))}
          </ol>
        )}

        {datos && !soloLeer && (
          <button type="button" onClick={() => { setLista((l) => [...l, { titulo: 'Cláusula nueva', texto: '' }]); setCambiado(true); }}
            className="w-full px-3 py-2.5 rounded-xl border border-dashed border-[var(--primary)]/60 text-[var(--primary)] text-[0.8125rem] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Agregar una cláusula
          </button>
        )}

        {datos && (
          <div className="flex flex-wrap gap-2 sticky bottom-0 bg-slate-50 dark:bg-neutral-950 pt-2 pb-1">
            {!soloLeer && (
              <button type="button" onClick={() => void guardar(aClausulas(lista))} disabled={ocupado || !cambiado} className={`${BOTON} bg-[var(--primary)] text-white`}>
                {ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar el texto
              </button>
            )}
            <button type="button" onClick={() => void verPdf()} disabled={ocupado} className={`${BOTON} bg-slate-100 dark:bg-neutral-800`}>
              <FileText className="w-3.5 h-3.5" /> {cambiado && !soloLeer ? 'Guardar y ver en PDF' : 'Ver en PDF'}
            </button>
            {!soloLeer && datos.editado && (
              <button type="button" onClick={() => void volverAlModelo()} disabled={ocupado} className={`${BOTON} text-slate-600 dark:text-neutral-300`}>
                <RotateCcw className="w-3.5 h-3.5" /> Volver al modelo
              </button>
            )}
            {soloLeer && <span className="text-[0.75rem] text-slate-400 flex items-center gap-1"><Lock className="w-3 h-3" /> Para otro texto, una versión nueva del contrato.</span>}
          </div>
        )}
      </div>
    </div>
    {modalConfirmar}
    </>,
    document.body,
  );
};
