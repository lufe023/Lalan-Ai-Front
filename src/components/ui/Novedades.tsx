import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles, ArrowRight, Check } from 'lucide-react';
import { IOSModal } from './IOSModal';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { PERMISO_DE_PANTALLA } from '../../services/permisos';
import { bienvenidaEstaAbierta } from '../../services/bienvenida';
import { NOVEDADES, DIAS_NOVEDAD, type Novedad } from '../../data/novedades';

/** Un rato después de entrar, para no taparle lo primero que mira */
const ESPERA_MS = 2500;
/** Si la Bienvenida está abierta, se vuelve a mirar después */
const REINTENTO_MS = 8000;
const MS_DIA = 86_400_000;

const claveVistas = (userId: string) => `lalan.novedadesVistas:${userId}`;
function leerVistas(userId: string): string[] {
  try { return JSON.parse(localStorage.getItem(claveVistas(userId)) || '[]'); } catch { return []; }
}
function guardarVista(userId: string, id: string) {
  try { localStorage.setItem(claveVistas(userId), JSON.stringify([...new Set([...leerVistas(userId), id])])); } catch { /* sin almacenamiento */ }
}

/** Lo que esta persona no ha visto, puede usar y aún es nuevo (lo más nuevo primero) */
export function novedadesPendientes(userId: string, puede: (p?: any) => boolean, hoy = Date.now()): Novedad[] {
  const vistas = new Set(leerVistas(userId));
  return NOVEDADES.filter(n => !vistas.has(n.id)
    && hoy - new Date(`${n.fecha}T12:00:00`).getTime() <= DIAS_NOVEDAD * MS_DIA
    && puede(PERMISO_DE_PANTALLA[n.pantalla]));
}

/**
 * La ventana de «Lo nuevo»: una muestra de cada novedad y «Llévame» a la
 * pantalla donde está. Sale sola una vez; «Ahora no» también la da por vista.
 */
export const Novedades: React.FC = () => {
  const { currentUser, puede } = useAuth();
  const { navigateTo } = useApp();
  const [lista, setLista] = useState<Novedad[]>([]);
  const [i, setI] = useState(0);

  // Ni en soporte ni en Plataforma: esto es para el salón
  const aplica = !!currentUser && !currentUser.soporte && !['super_admin', 'support', 'especialista'].includes(currentUser.role);

  useEffect(() => {
    if (!aplica || !currentUser) return;
    let t: number;
    const mirar = () => {
      if (bienvenidaEstaAbierta()) { t = window.setTimeout(mirar, REINTENTO_MS); return; }
      setLista(novedadesPendientes(currentUser.id, puede));
      setI(0);
    };
    t = window.setTimeout(mirar, ESPERA_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aplica, currentUser?.id]);

  const actual = lista[i];
  const siguiente = useCallback(() => {
    if (!currentUser || !actual) return;
    guardarVista(currentUser.id, actual.id);
    if (i + 1 < lista.length) setI(i + 1); else setLista([]);
  }, [currentUser, actual, i, lista.length]);

  const llevame = () => {
    if (!currentUser || !actual) return;
    // Todas las de esta vez quedan vistas: se va a otra pantalla
    lista.forEach(n => guardarVista(currentUser.id, n.id));
    actual.preparar?.();
    setLista([]);
    navigateTo(actual.pantalla);
  };

  const contador = useMemo(() => (lista.length > 1 ? `${i + 1} de ${lista.length}` : undefined), [i, lista.length]);
  if (!actual) return null;

  return (
    <IOSModal isOpen onClose={siguiente} title="Lo nuevo en Lalan" subtitle={contador} forma="ventana">
      <div id="novedad" className="space-y-4 pb-2">
        <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-800/40">
          <picture>
            {actual.imagen.movil && <source media="(max-width: 639px)" srcSet={actual.imagen.movil} />}
            <img src={actual.imagen.pc} alt={actual.imagen.alt} className="w-full max-h-[30vh] sm:max-h-[46vh] object-cover object-top" />
          </picture>
        </div>
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Sparkles className="w-5 h-5 text-[var(--primary)] shrink-0" />{actual.titulo}
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-neutral-300">{actual.texto}</p>
          {!!actual.puntos?.length && (
            <ul className="mt-2.5 space-y-1.5">
              {actual.puntos.map(p => (
                <li key={p} className="flex items-start gap-2 text-[0.8125rem] text-slate-700 dark:text-neutral-200">
                  <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />{p}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
          <button type="button" onClick={siguiente}
            className="sm:flex-1 py-3 rounded-2xl text-sm font-bold text-slate-600 dark:text-neutral-300 bg-slate-100 dark:bg-neutral-800 ios-touch cursor-pointer">
            {i + 1 < lista.length ? 'Siguiente' : 'Ahora no'}
          </button>
          <button type="button" onClick={llevame}
            className="sm:flex-[2] py-3 rounded-2xl text-sm font-bold text-white bg-[var(--primary)] shadow-sm flex items-center justify-center gap-1.5 ios-touch cursor-pointer">
            {actual.boton ?? 'Llévame'} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </IOSModal>
  );
};
