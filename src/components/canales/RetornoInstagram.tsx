import { useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { terminarConexionInstagram } from '../../utils/instagramLogin';
import { guardarNumeros, guardarPendientes, terminarFacebook } from '../../utils/facebookLogin';
import { pedirSeccionAjustes } from '../ajustes/MenuAjustes';
import { terminarConexionCanva } from '../../utils/canva';

/** Saca de la dirección los parámetros de vuelta (para que recargar no lo repita) */
function limpiarDireccion(claves: string[]) {
  const q = new URLSearchParams(window.location.search);
  claves.forEach((k) => q.delete(k));
  window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}${window.location.hash}`);
}

/**
 * Al volver de Instagram o de Facebook en la misma pestaña (el teléfono o la
 * app instalada), la dirección trae ?ig_code=… o ?fb_code=…: aquí se termina.
 *  · Instagram ("solo Instagram"): queda conectado ahí mismo.
 *  · Facebook: vuelven sus páginas y se abre "Lalan en los chats" para que
 *    la dueña elija la de su negocio, igual que en la computadora.
 *  · WhatsApp: queda conectado ahí mismo; si autorizó varios números, se
 *    abre "Lalan en los chats" para que elija cuál.
 *  · Canva («Pásale a Lalan tu catálogo»): queda conectada y se vuelve al
 *    Catálogo, donde Lalan sigue leyendo el diseño que la dueña pegó.
 */
export const RetornoInstagram: React.FC = () => {
  const { recargarBots, showToast, navigateTo } = useApp();
  const hecho = useRef(false);
  useEffect(() => {
    if (hecho.current) return;
    const q = new URLSearchParams(window.location.search);

    const ig = { code: q.get('ig_code'), state: q.get('ig_state'), error: q.get('ig_error') };
    if (ig.code || ig.error) {
      hecho.current = true;
      limpiarDireccion(['ig_code', 'ig_state', 'ig_error']);
      if (!ig.code || !ig.state) {
        showToast('No se conectó Instagram', ig.error === 'cancelado' ? 'Cerraste la ventana antes de aceptar.' : `Instagram: ${ig.error}`, 'warning');
        return;
      }
      terminarConexionInstagram(ig.code, ig.state)
        .then(async (r) => { await recargarBots(); showToast('Instagram conectado', `Lalan ya recibe los mensajes de ${r.instagram}.`, 'success'); })
        .catch((e) => showToast('No se pudo conectar Instagram', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'));
      return;
    }

    const canva = { code: q.get('canva_code'), state: q.get('canva_state'), error: q.get('canva_error') };
    if (canva.code || canva.error) {
      hecho.current = true;
      limpiarDireccion(['canva_code', 'canva_state', 'canva_error']);
      if (!canva.code || !canva.state) {
        showToast('No se conectó Canva', canva.error === 'cancelado' || canva.error === 'access_denied' ? 'Cerraste la ventana antes de aceptar.' : `Canva: ${canva.error}`, 'warning');
        navigateTo('catalog');
        return;
      }
      terminarConexionCanva(canva.code, canva.state)
        .then((r) => showToast('Canva conectado', `Lalan ya puede abrir tus diseños${r.cuenta ? ` de ${r.cuenta}` : ''}.`, 'success'))
        .catch((e) => showToast('No se pudo conectar Canva', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'))
        // Al Catálogo: «Pásale a Lalan tu catálogo» se abre solo con el enlace que estaba leyendo
        .finally(() => navigateTo('catalog'));
      return;
    }

    const fb = { code: q.get('fb_code'), state: q.get('fb_state'), error: q.get('fb_error') };
    if (fb.code || fb.error) {
      hecho.current = true;
      limpiarDireccion(['fb_code', 'fb_state', 'fb_error']);
      if (!fb.code || !fb.state) {
        showToast('No se conectó', fb.error === 'cancelado' ? 'Cerraste la ventana antes de aceptar.' : `Meta: ${fb.error}`, 'warning');
        return;
      }
      terminarFacebook(fb.code, fb.state)
        .then(async (r) => {
          if ('whatsapp' in r) {
            const w = r.whatsapp;
            if (w.elegir) guardarNumeros({ canal: 'whatsapp', locationId: r.locationId, ...w.elegir });
            else {
              await recargarBots();
              showToast('WhatsApp conectado', w.avisos[0] ?? `Lalan ya recibe los mensajes${w.numero ? ` de ${w.numero}` : ''}.`, w.avisos.length ? 'warning' : 'success');
            }
            pedirSeccionAjustes('chats');
            navigateTo('settings');
            return;
          }
          if (!r.paginas.length) {
            showToast('No hay páginas', 'Tu usuario de Facebook no administra ninguna página, o no la marcaste en la ventana de Meta.', 'warning');
            return;
          }
          // La pantalla de conectar las toma y muestra para elegir
          guardarPendientes(r);
          pedirSeccionAjustes('chats');
          navigateTo('settings');
        })
        .catch((e) => showToast('No se pudo conectar', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'));
    }
  }, [recargarBots, showToast, navigateTo]);
  return null;
};
