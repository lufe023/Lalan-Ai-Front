import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, TriangleAlert } from 'lucide-react';
import { URL_API } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { pedirSeccionAjustes } from '../ajustes/MenuAjustes';

/** Lo que dice el servidor al terminar (nada del permiso de Meta: solo cómo quedó) */
interface Vuelta { conectado: boolean; numero: string | null; nombre: string | null; avisos: string[]; elegir: boolean; coexistencia: boolean }

type Estado = { paso: 'conectando' } | { paso: 'listo'; r: Vuelta } | { paso: 'error'; texto: string };

/**
 * La vuelta de Meta al conectar WhatsApp: /app/?wa_code=…&wa_state=…
 *
 * En la app instalada del iPhone, Meta se abre en una hoja aparte del
 * navegador. Esa hoja no tiene la sesión de Lalan: antes caía en «Entrar»,
 * el código se perdía y el botón de la app se quedaba girando (Ana nail's,
 * 28 nov 2026). Aquí se termina SIN sesión (el servidor confía en el state
 * firmado) y se le dice a la dueña que ya puede cerrar la hoja. La app, al
 * volver a primer plano, recarga sola.
 */
/*
 * El estado vive fuera del componente: la app monta y desmonta su árbol al
 * arrancar (bienvenida, sesión), y el código de Meta se lee y se usa UNA vez.
 */
let actual: Estado | null = null;
let arrancado = false;
const oyentes = new Set<(e: Estado | null) => void>();
/*
 * Y se guarda en sessionStorage: en una hoja nueva la app puede recargarse
 * sola al arrancar (el service worker toma el control) y se perdía la
 * pantalla, o el pedido a medias. Al recargar se sigue donde iba.
 */
const CLAVE = 'lalan-vuelta-whatsapp';
type Guardado = { estado: Estado; code?: string; state?: string };
const leerGuardado = (): Guardado | null => { try { return JSON.parse(sessionStorage.getItem(CLAVE) || 'null'); } catch { return null; } };
const guardar = (g: Guardado | null) => { try { if (g) sessionStorage.setItem(CLAVE, JSON.stringify(g)); else sessionStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ } };
const poner = (e: Estado | null, pedido?: { code: string; state: string }) => {
  actual = e;
  guardar(e ? { estado: e, ...(pedido ?? {}) } : null);
  oyentes.forEach((f) => f(e));
};

function terminar(code: string, state: string) {
  poner({ paso: 'conectando' }, { code, state });
  fetch(`${URL_API}/bots/conexion/whatsapp/vuelta`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, state }),
  })
    .then(async (res) => {
      const d = await res.json().catch(() => ({}));
      // 409: ese código ya conectó (la app se recargó mientras esperaba la respuesta)
      if (res.status === 409) { poner({ paso: 'listo', r: { conectado: true, numero: null, nombre: null, avisos: [], elegir: false, coexistencia: false } }); return; }
      if (!res.ok) throw new Error(Array.isArray(d?.message) ? d.message[0] : d?.message || 'No se pudo terminar la conexión.');
      poner({ paso: 'listo', r: d as Vuelta });
    })
    .catch((e) => poner({ paso: 'error', texto: (e as Error).message || 'No se pudo terminar la conexión.' }));
}

function arrancar() {
  if (arrancado) return;
  arrancado = true;
  const q = new URLSearchParams(window.location.search);
  const code = q.get('wa_code'), state = q.get('wa_state'), error = q.get('wa_error');
  if (!code && !error) {
    const g = leerGuardado();
    if (!g) return;
    if (g.estado.paso === 'conectando' && g.code && g.state) terminar(g.code, g.state);
    else if (g.estado.paso !== 'conectando') poner(g.estado);
    else guardar(null);
    return;
  }
  ['wa_code', 'wa_state', 'wa_error'].forEach((k) => q.delete(k));
  window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}${window.location.hash}`);
  if (!code || !state) {
    poner({ paso: 'error', texto: error === 'cancelado' ? 'Cerraste Meta antes de terminar. No se conectó nada.' : `Meta dijo: ${error}` });
    return;
  }
  terminar(code, state);
}

export const VueltaWhatsapp: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const { recargarBots, navigateTo, showToast } = useApp();
  const [estado, setEstadoLocal] = useState<Estado | null>(actual);
  const setEstado = poner;

  useEffect(() => {
    oyentes.add(setEstadoLocal);
    arrancar();
    setEstadoLocal(actual);
    return () => { oyentes.delete(setEstadoLocal); };
  }, []);

  // Con sesión (computadora o teléfono en el navegador): se sigue en «Lalan en los chats»
  useEffect(() => {
    if (estado?.paso !== 'listo' || isLoading || !isAuthenticated) return;
    const { r } = estado;
    void recargarBots();
    if (!r.elegir) showToast('WhatsApp conectado', r.avisos[0] ?? `Lalan ya recibe los mensajes${r.numero ? ` de ${r.numero}` : ''}.`, r.avisos.length ? 'warning' : 'success');
    pedirSeccionAjustes('chats');
    navigateTo('settings');
    setEstado(null);
  }, [estado, isAuthenticated, isLoading, recargarBots, navigateTo, showToast]);

  if (!estado || (estado.paso === 'listo' && isAuthenticated)) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[var(--color-bg,#FCF8F9)] p-4 dark:bg-[#120C0F]" role="dialog" aria-modal="true" aria-labelledby="vuelta-wa-titulo">
      <div className="w-full max-w-sm text-center">
        {estado.paso === 'conectando' && (
          <>
            <Loader2 className="mx-auto mb-3 h-10 w-10 animate-spin text-[#25D366]" aria-hidden />
            <h1 id="vuelta-wa-titulo" className="text-xl font-bold text-[#251A1F] dark:text-[#F7ECEF]">Conectando tu WhatsApp…</h1>
            <p className="mt-2 text-[15px] text-[#5E4B53] dark:text-[#D2BFC6]">Un momento. No cierres esta pantalla.</p>
          </>
        )}
        {estado.paso === 'listo' && (
          <>
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-[#25D366]" aria-hidden />
            <h1 id="vuelta-wa-titulo" className="text-xl font-bold text-[#251A1F] dark:text-[#F7ECEF]">
              {estado.r.elegir ? 'Falta elegir el número' : 'WhatsApp conectado'}
            </h1>
            <p className="mt-2 text-[15px] text-[#5E4B53] dark:text-[#D2BFC6]">
              {estado.r.elegir
                ? 'Autorizaste varios números. Vuelve a Lalan y elige cuál usa tu salón.'
                : `Lalan ya recibe los mensajes${estado.r.numero ? ` de ${estado.r.numero}` : ''}.`}
            </p>
            {estado.r.avisos.map((a) => <p key={a} className="mt-2 text-[14px] text-amber-700 dark:text-amber-300">{a}</p>)}
            <p className="mt-4 text-[15px] font-semibold text-[#251A1F] dark:text-[#F7ECEF]">
              Ya puedes cerrar esta pantalla (toca «OK» o «Listo» arriba) y volver a Lalan.
            </p>
          </>
        )}
        {estado.paso === 'error' && (
          <>
            <TriangleAlert className="mx-auto mb-3 h-10 w-10 text-amber-500" aria-hidden />
            <h1 id="vuelta-wa-titulo" className="text-xl font-bold text-[#251A1F] dark:text-[#F7ECEF]">No se conectó el WhatsApp</h1>
            <p className="mt-2 text-[15px] text-[#5E4B53] dark:text-[#D2BFC6]">{estado.texto}</p>
            <p className="mt-4 text-[15px] text-[#251A1F] dark:text-[#F7ECEF]">Cierra esta pantalla y vuelve a Lalan.</p>
          </>
        )}
        {estado.paso !== 'conectando' && (
          <button type="button" onClick={() => setEstado(null)} className="mt-6 rounded-full bg-[#C46B7C] px-6 py-3 text-[15px] font-semibold text-white">
            Entendido
          </button>
        )}
      </div>
    </div>
  );
};
