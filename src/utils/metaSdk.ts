/**
 * La ventana de Meta para conectar cuentas (SDK de JavaScript de Facebook).
 * Se carga solo cuando alguien toca "Conectar", no en cada visita.
 */

export interface ConfigMeta {
  appId: string | null; whatsappConfigId: string | null; loginConfigId: string | null; version: string;
  whatsapp: boolean; paginas: boolean;
  /** Variables que faltan en el servidor, por nombre (solo se le enseñan al equipo de Lalan) */
  faltan?: string[];
  /** "Conectar solo Instagram" (Iniciar sesión con Instagram, sin Facebook) está listo en el servidor */
  soloInstagram?: boolean;
  faltanSoloInstagram?: string[];
  /** Los extras exactos para Meta (los mismos que la vuelta por teléfono). Servidores viejos no los mandan */
  extrasWhatsapp?: { normal: Record<string, unknown>; coexistencia: Record<string, unknown> };
  /** Versión del registro de WhatsApp que se le pide a Meta (META_ES_VERSION) */
  esVersion?: 'v4' | 'v5';
}

/** Lo que devuelve el registro insertado de WhatsApp. Sin los ids, Lalan busca el número con el permiso */
export interface RegistroWhatsapp { code: string; wabaId?: string; phoneNumberId?: string; coexistencia: boolean }
/** Lo que se sabe del número que eligió en Meta: con la app del teléfono puede venir solo la cuenta */
type IdsWhatsapp = { wabaId: string; phoneNumberId?: string };

/** Tipos de evento que manda la ventana de WhatsApp */
const EVENTO_WA = {
  tipo: 'WA_EMBEDDED_SIGNUP', cancelar: 'CANCEL', error: 'ERROR',
  /** Terminó con su número de la app WhatsApp Business (coexistencia): Meta solo manda la cuenta (waba_id) */
  terminoConLaApp: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
} as const;

/** Permisos para Messenger e Instagram si no hay configuración de "Inicio de sesión para empresas" */
const PERMISOS_PAGINAS = 'pages_show_list,pages_messaging,pages_manage_metadata,business_management';

declare global { interface Window { FB?: any; fbAsyncInit?: () => void } }

let cargando: Promise<any> | null = null;
let iniciadoCon: string | null = null;

function sdk(cfg: ConfigMeta): Promise<any> {
  if (!cfg.appId) return Promise.reject(new Error('Falta configurar la app de Meta en el servidor.'));
  if (!cargando) {
    cargando = new Promise((resolve, reject) => {
      if (window.FB) { resolve(window.FB); return; }
      const s = document.createElement('script');
      s.src = 'https://connect.facebook.net/es_LA/sdk.js';
      s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
      s.onerror = () => { cargando = null; reject(new Error('No se pudo abrir Meta. Revisa la conexión o un bloqueador de anuncios.')); };
      window.fbAsyncInit = () => resolve(window.FB);
      document.body.appendChild(s);
    });
  }
  return cargando.then((FB) => {
    if (iniciadoCon !== cfg.appId) {
      FB.init({ appId: cfg.appId, autoLogAppEvents: true, xfbml: false, version: cfg.version });
      iniciadoCon = cfg.appId;
    }
    return FB;
  });
}

/** La dueña cerró la ventana de Meta sin terminar (no es un error de Lalan ni de Meta) */
export class CerroMeta extends Error {}

/** Abre el registro insertado de WhatsApp. `coexistencia`: el número sigue en la app WhatsApp Business. */
export async function abrirRegistroWhatsapp(cfg: ConfigMeta, coexistencia: boolean): Promise<RegistroWhatsapp> {
  const FB = await sdk(cfg);
  return new Promise((resolve, reject) => {
    let ids: IdsWhatsapp | null = null;
    let code: string | null = null;
    const listo = () => {
      if (ids && code) { window.removeEventListener('message', oir); resolve({ code, ...ids, coexistencia }); }
    };
    const oir = (ev: MessageEvent) => {
      if (!/(^|\.)facebook\.com$/.test(new URL(ev.origin).hostname)) return;
      let d: any; try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch { return; }
      if (d?.type !== EVENTO_WA.tipo) return;
      if (d.event === EVENTO_WA.cancelar) { window.removeEventListener('message', oir); reject(new CerroMeta('Se cerró la ventana antes de terminar.')); return; }
      if (d.event === EVENTO_WA.error) { window.removeEventListener('message', oir); reject(new Error(d.data?.error_message ?? 'Meta reportó un error.')); return; }
      // v5 manda la cuenta en messaging_account_ids. Con más de una no se adivina: Lalan las busca con el permiso
      const cuentas: unknown[] = Array.isArray(d.data?.messaging_account_ids) ? d.data.messaging_account_ids : [];
      const waba = d.data?.waba_id ?? (cuentas.length === 1 ? cuentas[0] : undefined);
      if (waba && d.data?.phone_number_id) { ids = { wabaId: String(waba), phoneNumberId: String(d.data.phone_number_id) }; listo(); return; }
      // Con la app del teléfono Meta avisa con la cuenta sola: Lalan busca el número con el permiso, sin esperar 8 s
      if (d.event === EVENTO_WA.terminoConLaApp && waba) { ids = { wabaId: String(waba) }; listo(); }
    };
    window.addEventListener('message', oir);
    // El SDK no acepta una función async aquí
    FB.login((r: any) => {
      code = r?.authResponse?.code ?? null;
      if (!code) { window.removeEventListener('message', oir); reject(new CerroMeta('No se completó la conexión.')); return; }
      listo();
      // Si el evento con los ids no llega, Lalan busca el número con el permiso en vez de quedarse esperando
      setTimeout(() => { if (!ids) { window.removeEventListener('message', oir); resolve({ code: code!, coexistencia }); } }, 8000);
    }, {
      config_id: cfg.whatsappConfigId,
      response_type: 'code',
      override_default_response_type: true,
      // Los mismos extras que usa la vuelta por teléfono (los decide el servidor: v4 o v5)
      extras: cfg.extrasWhatsapp?.[coexistencia ? 'coexistencia' : 'normal']
        ?? { setup: {}, sessionInfoVersion: '3', ...(coexistencia ? { featureType: 'whatsapp_business_app_onboarding' } : {}) },
    });
  });
}

/** Inicia sesión con Facebook para elegir la página (Messenger) y su Instagram. Devuelve el token de usuario. */
export async function abrirLoginPaginas(cfg: ConfigMeta): Promise<string> {
  const FB = await sdk(cfg);
  return new Promise((resolve, reject) => {
    FB.login((r: any) => {
      const token = r?.authResponse?.accessToken;
      token ? resolve(token) : reject(new Error('No se completó la conexión.'));
    }, cfg.loginConfigId ? { config_id: cfg.loginConfigId } : { scope: PERMISOS_PAGINAS });
  });
}
