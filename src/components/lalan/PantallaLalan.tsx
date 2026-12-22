import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, type TargetAndTransition } from 'motion/react';
import { ArrowDown, ArrowUp, BellRing, Check, Copy, FileDown, FileText, Images, Keyboard, Loader2, MapPin, MessageCircle, MessageSquareText, Mic, MicOff, Minimize2, MoreHorizontal, Music2, Navigation, Receipt, RotateCcw, Search, Send, ShoppingCart, Sparkles, Square, ThumbsDown, ThumbsUp, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { api, subirArchivo } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { avisarCambioBienvenida } from '../../services/bienvenida';
import { useAuth } from '../../context/AuthContext';
import { useEscucha } from '../../hooks/useEscucha';
import { useVistaVisible } from '../../hooks/useVistaVisible';
import { AjustesLalan, ajustesLalan, cargarAjustesLalan, msDePausa, NOMBRE_PAUSA, VOCES_AURA, type Pausa } from '../../utils/ajustesLalan';
import { FondoVivo } from '../ui/FondoVivo';
import { PAPEL_TAPIZ_SALON } from './papelTapiz';
import {
  alCargarVoces, callarLalan, callarSiempre, contextoDeAudio, decirComoLalan, despertarVoz, estaCallada, guardarPausa, guardarSeguirEscuchando,
  auraElegida, guardarInterrumpir, guardarVoz, hayVoz, interrumpirGuardado, lalanHablando, pausaGuardada, pausarLalan, prepararAudio, seguirEscuchando,
  seguirLalan, soltarAudio, tonoEscucho, usaVozDeNube, vozDeLalan, vozDeNube, vocesEnEspanol,
} from '../../utils/vozLalan';
import { vigilarInterrupcion, type Interrupcion } from '../../utils/interrupcion';
import { EsferaLalan, ModoEsfera } from './EsferaLalan';
import { ElegirEsfera } from './ElegirEsfera';
import { iniciarGuia } from '../guias/GuiaEnCurso';
import { guiaPorId } from '../../data/guias';
import { descargarPlan, MisPlanes } from './MisPlanes';
import { VerComo } from '../minitutoriales/VerComo';
import { usePlan } from '../../context/PlanContext';
import { ABRIR_FACTURA, ABRIR_PEDIDO, EVENTO_ABRIR_FACTURA, EVENTO_ABRIR_PEDIDO } from '../../services/compras';
import { irA } from '../../services/avisos';
import { alRecibir } from '../../services/socket';
import { avisarCambioPendientes, cuandoConAviso, pendientesApi } from '../../services/pendientes';
import { TuDiaLalan } from './TuDiaLalan';
import { ponerCancion, textoDePuesta } from '../musica/BuscarCancion';
import { DiasAnteriores, resaltar, type DiaAnterior } from './DiasLalan';
import { BuscarLalan, type ResultadoBusqueda } from './BuscarLalan';
import { marcarLalanDescubierta, tocaPista, useLalanDescubierta } from './descubrirLalan';
import { DURACION_MINIMIZAR, ESTILOS_MINIMIZAR, estiloMinimizar, genioDesdeBurbuja, guardarEstiloMinimizar, salidaHaciaBurbuja, type Destino, type EstiloMinimizar } from './minimizarLalan';

interface Accion {
  id: string; tipo: 'indicacion' | 'mensaje' | 'servicio' | 'rendimiento' | 'guia' | 'documento' | 'tutorial' | 'recuerdo' | 'compra' | 'recordatorio' | 'cancion'; resumen: string;
  estado: 'pendiente' | 'hecha' | 'descartada' | 'fallida'; resultado: string | null; conversacionId: string | null;
  /** "Llévame": la tarea a la que lleva y en qué sede */
  guia?: GuiaTarjeta | null;
  /** Un plan guardado: cuál es, para descargarlo en PDF */
  documento?: DocumentoTarjeta | null;
  /** "Ver cómo": un minitutorial con fotos de algo que se hace fuera de la app */
  tutorial?: TutorialTarjeta | null;
  /** Repetir una compra: el pedido de antes y, ya confirmada, el borrador nuevo */
  compra?: CompraTarjeta | null;
  /** Un recordatorio o encargo que Lalan guardó */
  recordatorio?: RecordatorioTarjeta | null;
  /** Una canción que Lalan puso en la pantalla de música */
  cancion?: CancionTarjeta | null;
}
interface CancionTarjeta {
  id: string | null; videoId: string; titulo: string; canal: string; portada: string;
  modo: 'ahora' | 'cola'; sonando: boolean; posicion: number; sede: string; sedeId: string; altavoz: string | null;
  otras: { videoId: string; titulo: string; canal: string; portada: string }[];
}
interface RecordatorioTarjeta { id: string; texto: string; cuando: string; para: string | null; aviso?: string | null }
interface CompraTarjeta { ordenId: string; numero: string; nuevoId: string | null; nuevoNumero: string | null }
interface TutorialTarjeta { tema: string; nombre: string }
interface DocumentoTarjeta { id: string; titulo: string; sede: string }
interface GuiaTarjeta { id: string; nombre: string; sedeId: string | null; sede: string | null }
interface Mensaje {
  id: string; deLalan: boolean; texto: string; porVoz: boolean; creadoEn: string; accion: Accion | null; util?: boolean | null;
  /** Se dijo por WhatsApp (su número de confianza): la misma conversación */
  porWhatsapp?: boolean;
  /** Se pinta al tocar Enviar, antes de que el servidor conteste (lo hablado sale con puntitos hasta tener su texto) */
  enviando?: boolean;
}
/** `seguir`: le habló encima y no dijo nada que pida respuesta: Lalan sigue donde iba */
interface Respuesta { mensajes: Mensaje[]; seguir?: boolean }

const EVENTO_ABRIR = 'lalan:abrir';

/** Une dos listas de mensajes sin repetir (lo nuevo manda: trae la tarjeta al día) */
/** Si Lalan no contestó en este rato, ya no se muestran los puntitos (algo falló del otro lado) */
const PENSANDO_POR_WHATSAPP_MS = 3 * 60 * 1000;

function juntar(antes: Mensaje[], nuevos: Mensaje[]): Mensaje[] {
  const ids = new Set(nuevos.map((m) => m.id));
  return [...antes.filter((m) => !ids.has(m.id)), ...nuevos].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

/** Abre la pantalla de Lalan desde cualquier lado (botón del menú, aviso…) */
export function abrirLalan() {
  // El toque que abre también "despierta" la voz y el micrófono en el iPhone.
  // En silencio no se toca la voz: en el iPhone, una voz "despierta" mientras se
  // abre el micrófono puede dejar la grabación muda.
  if (!estaCallada()) despertarVoz();
  prepararAudio();
  // Ya sabe dónde está Lalan: la esfera deja de llamarla con el halo y la pastilla
  marcarLalanDescubierta();
  window.dispatchEvent(new Event(EVENTO_ABRIR));
}

/**
 * Lalan en burbuja: se minimiza (o se va con "Llévame") y sigue la charla
 * desde una esfera flotante. El botón de siempre se esconde mientras tanto
 * para que no haya dos esferas.
 */
let enBurbuja = false;
const oyentesBurbuja = new Set<() => void>();
function ponerBurbuja(v: boolean) {
  if (enBurbuja === v) return;
  enBurbuja = v;
  oyentesBurbuja.forEach((f) => f());
}
function useEnBurbuja() {
  return useSyncExternalStore((f) => { oyentesBurbuja.add(f); return () => { oyentesBurbuja.delete(f); }; }, () => enBurbuja);
}

/** Quién puede hablar con Lalan aquí: la administración del salón */
export function puedeHablarConLalan(rol?: string) {
  return rol === 'admin' || rol === 'super_admin';
}

/** Lo que dice la pastilla sobre la esfera. Para quien ya sabe usarla, la versión corta */
/**
 * En PC (1024 px o más) la pantalla se reparte en dos paneles: la esfera a
 * un lado y la conversación al otro. La columna de teléfono estirada a un
 * monitor se veía vacía, con la esfera tapando el texto.
 */
const ESCRITORIO = '(min-width: 1024px)';
function usePantallaGrande() {
  const [grande, setGrande] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(ESCRITORIO).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(ESCRITORIO);
    if (!mq) return;
    const cambio = () => setGrande(mq.matches);
    mq.addEventListener('change', cambio);
    return () => mq.removeEventListener('change', cambio);
  }, []);
  return grande;
}

/** Para empezar sin pensar qué decir (en PC, al lado de la esfera) */
const SUGERENCIAS = ['¿Cómo se ve mi día?', '¿Quién me está esperando?', '¿Qué se está acabando en el inventario?'];

/** Los paneles de PC: vidrio sobre el fondo, como las tarjetas del quiosco */
const VIDRIO = 'rounded-[2rem] bg-white/65 dark:bg-neutral-900/55 backdrop-blur-xl border border-white/70 dark:border-white/10 shadow-xl shadow-black/[0.04]';

const TEXTO_ESTADO: Record<ModoEsfera, { nueva: string; sabe: string | null }> = {
  reposo: { nueva: 'Toca la esfera y háblame', sabe: null },
  escuchando: { nueva: 'Te escucho… (toca cuando termines)', sabe: 'Te escucho…' },
  pensando: { nueva: 'Pensando…', sabe: 'Pensando…' },
  hablando: { nueva: 'Toca para interrumpirme', sabe: null },
};
/** Después de tantas preguntas con la voz, ya sabe cómo funciona: menos ayudas en pantalla */
const YA_SABE_TRAS = 5;
/** Cuánto se ve la pastilla antes de desvanecerse */
const PASTILLA_MS = 3500;
const CLAVE_USOS = 'lalan_asistente_usos_voz';
const usosDeVoz = () => { try { return Number(localStorage.getItem(CLAVE_USOS)) || 0; } catch { return 0; } };
const contarUsoDeVoz = () => { try { localStorage.setItem(CLAVE_USOS, String(usosDeVoz() + 1)); } catch { /* noop */ } };

/**
 * La pantalla de Lalan, como Siri: una esfera que escucha, piensa y habla.
 * La persona toca y habla; cuando se calla, la frase se pasa a texto en el
 * servidor (su audio no se guarda) y Lalan responde con lo que sabe del
 * salón, en texto y con la voz del teléfono. Para escribirle a una clienta
 * solo propone: una tarjeta "¿Se lo mando?" que se confirma con un toque o
 * diciendo "sí".
 */
export const PantallaLalan: React.FC = () => {
  const { currentUser } = useAuth();
  const { navigateTo, activeConversationId, setActiveConversationId, recargarCatalogo, currentScreen } = useApp();
  const { tieneModulo } = usePlan();
  const { puede } = useAuth();
  // El botón de la factura: quien registra compras y con Compras en su plan (va con Inventario)
  const puedeFactura = tieneModulo('inventario') && puede('compras.gestionar');
  const [abierta, setAbierta] = useState(false);
  const burbuja = useEnBurbuja();
  // La esfera del teléfono tirada al zafacón con Lalan cerrada: se guarda solo un rato. En el teléfono no hay
  // otra forma de llamar a Lalan, así que vuelve al cambiar de pantalla o al regresar a la app.
  const [esferaGuardada, setEsferaGuardada] = useState(false);
  useEffect(() => { setEsferaGuardada(false); }, [currentScreen]);
  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === 'visible') setEsferaGuardada(false); };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, []);
  // Lo que dijo mientras estaba en burbuja (útil en silencio, cuando no habla)
  const [sinLeer, setSinLeer] = useState(false);
  /** La conversación sigue viva (abierta o en burbuja): al volver no se recarga */
  const sesionViva = useRef(false);
  const sesion = useRef(0);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  /** El día de hoy del salón y los días anteriores con Lalan (cada uno se abre aparte) */
  const [hoy, setHoy] = useState('');
  const [dias, setDias] = useState<DiaAnterior[]>([]);
  const [cargando, setCargando] = useState(false);
  const [modo, setModo] = useState<ModoEsfera>('reposo');
  /** El mensaje que Lalan está diciendo otra vez (con «Escuchar de nuevo») */
  const [repitiendo, setRepitiendo] = useState<string | null>(null);
  const [pulso, setPulso] = useState(0);
  const [error, setError] = useState('');
  const hayRuido = useRef(false);
  // Los avisos se van solos: no se quedan en rojo toda la conversación
  useEffect(() => {
    if (!error) return;
    const id = window.setTimeout(() => setError(''), 7000);
    return () => window.clearTimeout(id);
  }, [error]);
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState('');
  const [menu, setMenu] = useState(false);
  const [verPlanes, setVerPlanes] = useState(false);
  const [uso, setUso] = useState<Uso | null>(null);
  // Al abrir el menú: cuánto le queda (preguntas de hoy, voz del mes, mensajes del plan)
  useEffect(() => {
    if (!menu) return;
    api.get<Uso>('/asistente/uso').then(setUso).catch(() => undefined);
  }, [menu]);
  const [callada, setCallada] = useState(estaCallada);
  const calladaAhora = useRef(callada);
  calladaAhora.current = callada;
  const [voces, setVoces] = useState<SpeechSynthesisVoice[]>(vocesEnEspanol);
  // Lo elegido en este aparato: "nube…" (la voz natural) o el nombre de una voz del teléfono
  const [vozActual, setVozActual] = useState<string | null>(() => (usaVozDeNube() ? vozDeNube(auraElegida()) : vozDeLalan()?.name ?? null));
  const [resolviendo, setResolviendo] = useState<string | null>(null);
  const [aj, setAj] = useState<AjustesLalan>(ajustesLalan);
  // El fondo lo elige el super admin en Plataforma → Lalan: dibujitos o el del quiosco
  const fondoQuiosco = aj.fondoLalan === 'quiosco';
  // Lo que eligió este aparato; si nunca eligió, vale lo global (Plataforma → Lalan)
  const [seguirAqui, setSeguirAqui] = useState<boolean | null>(seguirEscuchando);
  const [pausaAqui, setPausaAqui] = useState<Pausa | null>(pausaGuardada);
  const seguir = seguirAqui ?? aj.seguirEscuchando;
  // Interrumpirla hablándole: Plataforma lo apaga para todos; si está encendido, cada aparato puede apagarlo
  const [interrumpirAqui, setInterrumpirAqui] = useState<boolean | null>(interrumpirGuardado);
  const interrumpir = aj.interrumpirConVoz && (interrumpirAqui ?? true);
  const pausa: Pausa = pausaAqui ?? aj.pausaPorDefecto;
  const pausaAhora = useRef(pausa);
  pausaAhora.current = pausa;
  const [altoAbajo, setAltoAbajo] = useState(240);
  const grande = usePantallaGrande();
  const abajo = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  /** Subió a leer otros días: aparece «Volver a hoy» */
  const [lejosDeHoy, setLejosDeHoy] = useState(false);
  /** La dueña está al final de la charla (si subió a leer, lo nuevo no la jala) */
  const alFinal = useRef(true);
  /** Llegó algo de Lalan mientras ella leía más arriba */
  const [nuevoDeLalan, setNuevoDeLalan] = useState(false);
  const alMoverLista = (el: HTMLDivElement) => {
    const falta = el.scrollHeight - el.scrollTop - el.clientHeight;
    alFinal.current = falta < 120;
    if (alFinal.current) setNuevoDeLalan(false);
    setLejosDeHoy(falta > 500);
  };
  /** «Buscar en lo que hablamos» abierto, y a qué mensaje llevar al elegir */
  const [buscando, setBuscando] = useState(false);
  const [irAlBuscado, setIrAlBuscado] = useState<{ dia: string; mensaje?: string; vez: number } | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  /** El cuadro para escribir del teléfono: crece con el texto */
  const cuadro = useRef<HTMLTextAreaElement>(null);
  /** La esfera que se ve ahora (grande, o la chiquita escribiendo): de ahí sale volando al minimizar */
  const esferaVista = useRef<HTMLButtonElement>(null);
  /** Cómo se va la pantalla al minimizar (null = se desvanece, al cerrar del todo) */
  const [salida, setSalida] = useState<TargetAndTransition | null>(null);
  /** Mientras la pantalla viaja a la burbuja, la burbuja espera para aparecer al llegar */
  const [aterrizando, setAterrizando] = useState(false);
  const [viaje, setViaje] = useState<{ de: DOMRect; a: Destino } | null>(null);
  const [llegoVolando, setLlegoVolando] = useState(false);
  /** El genio va con sombra y el fondo un poco oscuro: así se ve la forma entrando */
  const [conGenio, setConGenio] = useState(false);
  /** Cómo aparece la pantalla al abrir (null = aparece suave, como siempre) */
  const [aparecer, setAparecer] = useState<{ initial: TargetAndTransition; animate: TargetAndTransition } | null>(null);
  const tAterriza = useRef(0);
  const [estiloMin, setEstiloMin] = useState<EstiloMinimizar>(estiloMinimizar);
  // El cuadro de escribir crece con lo escrito y vuelve a una línea al enviar
  useEffect(() => {
    const el = cuadro.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [texto, escribiendo]);
  /**
   * Para la conversación continua: si la persona viene hablando (no
   * escribiendo), cuando Lalan termina de hablar el micrófono se abre solo.
   */
  const conVoz = useRef(true);
  const vivo = useRef({ abierta: false, modo: 'reposo' as ModoEsfera, seguir: true, escribiendo: false, interrumpir: true });
  // En burbuja la charla sigue: cuenta como abierta para seguir escuchando
  vivo.current = { abierta: abierta || burbuja, modo, seguir, escribiendo, interrumpir };
  const escucharSola = useRef<() => void>(() => undefined);
  /** El micrófono atento mientras Lalan habla (para interrumpirla) */
  const oido = useRef<Interrupcion | null>(null);
  const [nivelOido, setNivelOido] = useState(0);
  /** Cada vez que Lalan empieza a decir algo: lo de una vez anterior ya no decide nada */
  const decires = useRef(0);
  const preguntarConVozRef = useRef<(audio: Blob, interrumpio?: boolean) => void>(() => undefined);
  const soltarOido = () => { oido.current?.soltar(); oido.current = null; setNivelOido(0); };

  useEffect(() => {
    const abrir = () => {
      // Con el genio, Lalan sale de su burbuja igual que entró
      const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      setAparecer(!quieto && estiloMinimizar() === 'genio' ? genioDesdeBurbuja(destinoBurbuja()) : null);
      ponerBurbuja(false); setSinLeer(false); setAbierta(true);
    };
    window.addEventListener(EVENTO_ABRIR, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR, abrir);
  }, []);

  // Desde WhatsApp: «Te lo dejé en Lalan, dentro de la app» abre /app/?lalan=1 con Lalan abierta
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.get('lalan') !== '1') return;
      u.searchParams.delete('lalan');
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
      const t = window.setTimeout(() => window.dispatchEvent(new Event(EVENTO_ABRIR)), 400);
      return () => window.clearTimeout(t);
    } catch { /* nada */ }
  }, []);

  useEffect(() => alCargarVoces(() => { setVoces(vocesEnEspanol()); if (!usaVozDeNube()) setVozActual(vozDeLalan()?.name ?? null); }), []);
  // Los ajustes llegan después de abrir: si Plataforma tiene la voz natural, el menú la marca
  useEffect(() => { setVozActual(usaVozDeNube() ? vozDeNube(auraElegida()) : vozDeLalan()?.name ?? null); }, [aj.motorVoz]);

  // Lo que mide la parte de abajo: la conversación deja ese espacio al final para que nada quede tapado
  useEffect(() => {
    const el = abajo.current;
    if (!el) return;
    const medir = () => setAltoAbajo(el.offsetHeight);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [abierta, escribiendo, grande]);

  // Dos cuadros: React pinta el mensaje nuevo después del primero y así se baja hasta el final de verdad
  const bajar = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    alFinal.current = true;
    setNuevoDeLalan(false);
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: 'smooth' });
  }));

  // Con el teclado abierto la pantalla se ajusta a lo que se ve y baja al último mensaje
  const vista = useVistaVisible(abierta);
  const conTeclado = !!vista?.teclado;
  useEffect(() => { if (conTeclado) bajar(); }, [conTeclado, vista?.alto]);
  // Al pasar a escribir, lo último de la charla queda a la vista, pegado al cuadro
  useEffect(() => { if (escribiendo) bajar(); }, [escribiendo]);

  /**
   * Mientras Lalan habla, el micrófono queda atento (si viene hablando, no
   * escribiendo): si le hablan encima se pausa; si no le dijeron nada, sigue;
   * si de verdad le dijeron algo, la frase se manda como pregunta.
   */
  const armarOido = (mia: number) => {
    soltarOido();
    const v = vivo.current;
    if (!v.interrumpir || !conVoz.current || v.escribiendo || !v.abierta) return;
    const a = ajustesLalan();
    void vigilarInterrupcion({
      ajustes: { vozParaPausarMs: a.vozParaPausarMs, retomarTrasMs: a.retomarTrasMs, sensibilidad: a.sensibilidadInterrupcion, esperaMs: msDePausa(pausaAhora.current, a) },
      contexto: contextoDeAudio(),
      suena: lalanHablando,
      pausar: () => { pausarLalan(); setModo('escuchando'); },
      seguir: () => { seguirLalan(); setNivelOido(0); setModo('hablando'); },
      tomarTurno: () => { conVoz.current = true; },
      alTerminar: (audio) => { oido.current = null; setNivelOido(0); preguntarConVozRef.current(audio, true); },
      alNivel: setNivelOido,
    }).then((o) => {
      // Lalan ya terminó (o la callaron) mientras se abría el micrófono
      if (o && mia !== decires.current) { o.soltar(); return; }
      oido.current = o;
    });
  };

  /**
   * Lalan dice su último mensaje (si no está callada). `repetir`: el id del
   * mensaje que la dueña pidió escuchar de nuevo; suena aunque esté en
   * silencio y al terminar no abre el micrófono solo.
   */
  const decir = useCallback(async (t: string, repetir?: string) => {
    // Se mira el silencio de AHORA (no el de cuando se hizo la pregunta): si la
    // pusieron en silencio mientras pensaba, ya no habla
    if ((calladaAhora.current && !repetir) || !hayVoz() || !t.trim()) { setModo('reposo'); setRepitiendo(null); return; }
    const mia = ++decires.current;
    setRepitiendo(repetir ?? null);
    setModo('hablando');
    armarOido(mia);
    await decirComoLalan(t, () => setPulso((p) => p + 1));
    // Ya empezó a decir otra cosa, o la persona tomó la palabra: esto ya no decide nada
    if (mia !== decires.current || oido.current?.enTurno()) return;
    soltarOido();
    if (repetir) { setRepitiendo(null); setModo((m) => (m === 'hablando' ? 'reposo' : m)); return; }
    // Terminó de hablar sola (no la interrumpieron): le toca a la persona
    const v = vivo.current;
    if (v.modo === 'hablando' && v.abierta && v.seguir && !v.escribiendo && conVoz.current) { escucharSola.current(); return; }
    setModo((m) => (m === 'hablando' ? 'reposo' : m));
  }, []);

  /** `pintado`: el mensaje que se pintó al enviar; lo reemplaza el que guardó el servidor */
  const recibir = useCallback((r: Respuesta, hablar = true, pintado?: string) => {
    if (pintado) setMensajes((antes) => antes.filter((m) => m.id !== pintado));
    if (!r.mensajes.length) { setModo('reposo'); return; }
    setMensajes((antes) => juntar(antes.filter((m) => m.id !== pintado), r.mensajes));
    if (enBurbuja && r.mensajes.some((m) => m.deLalan)) setSinLeer(true);
    // Guardó un servicio o un rendimiento (con el botón o diciendo "sí"): el catálogo y el aviso de la Bienvenida se ponen al día
    if (r.mensajes.some((m) => m.accion && (m.accion.tipo === 'servicio' || m.accion.tipo === 'rendimiento') && m.accion.estado === 'hecha')) {
      void recargarCatalogo();
      avisarCambioBienvenida();
    }
    // Si estaba leyendo más arriba no se la mueve: le sale «Nuevo mensaje de Lalan»
    if (alFinal.current) bajar();
    else if (r.mensajes.some((m) => m.deLalan)) setNuevoDeLalan(true);
    const ultimo = [...r.mensajes].reverse().find((m) => m.deLalan);
    if (hablar && ultimo) void decir(ultimo.texto);
    else setModo('reposo');
  }, [decir, recargarCatalogo]);

  /** Lo que la persona manda sale en pantalla al instante, sin esperar al servidor */
  const pintar = (texto: string, porVoz: boolean) => {
    const id = `enviando-${Date.now()}`;
    setMensajes((ms) => [...ms, { id, deLalan: false, texto, porVoz, creadoEn: new Date().toISOString(), accion: null, enviando: true }]);
    bajar();
    return id;
  };
  const despintar = (id: string) => setMensajes((ms) => ms.filter((m) => m.id !== id));

  const fallo = (e: unknown) => {
    setError((e as Error)?.message || 'Algo falló. Inténtalo otra vez.');
    setModo('reposo');
  };

  // Al abrir: la conversación de antes y, si hace rato que no hablan, el panorama del día
  useEffect(() => {
    if (!abierta) return;
    // Vuelve de la burbuja: la conversación ya está aquí
    if (sesionViva.current) { bajar(); return; }
    sesionViva.current = true;
    // Lo que llegue después de cerrarla del todo ya no se pinta (minimizar no la corta)
    const mia = ++sesion.current;
    const vigente = () => sesion.current === mia;
    setError('');
    setCargando(true);
    conVoz.current = true;
    // La voz (aparato o Cloudflare) sale de los ajustes: se esperan antes de que Lalan hable
    const ajustesListos = cargarAjustesLalan().then((a) => { if (vigente()) setAj(a); return a; });
    api.get<Respuesta & { hoy?: string; dias?: DiaAnterior[] }>('/asistente')
      // Se mezcla: el panorama puede llegar antes que la lista. Lo de otros días va en su día.
      .then((r) => {
        if (!vigente()) return;
        setMensajes((antes) => juntar(r.mensajes, antes));
        setHoy(r.hoy ?? '');
        setDias(r.dias ?? []);
        bajar();
      })
      .catch((e) => vigente() && fallo(e))
      .finally(() => vigente() && setCargando(false));
    setModo('pensando');
    api.post<Respuesta>('/asistente/panorama', {})
      .then(async (r) => { await ajustesListos; if (vigente()) recibir(r); })
      .catch(() => vigente() && setModo('reposo'));
  }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * Lo que pasa por WhatsApp sale aquí al momento, sin recargar: su mensaje,
   * los puntitos mientras Lalan piensa y la respuesta. El servidor solo manda
   * la señal; la conversación se pide por HTTP con su sesión.
   */
  const [pensandoPorWhatsapp, setPensandoPorWhatsapp] = useState(false);
  const listaViva = useRef(mensajes);
  listaViva.current = mensajes;
  useEffect(() => {
    if (!abierta) { setPensandoPorWhatsapp(false); return; }
    let pidiendo = false;
    let otraVez = false;
    let apagar = 0;
    const traer = () => {
      if (pidiendo) { otraVez = true; return; }
      pidiendo = true;
      api.get<Respuesta>('/asistente').then((r) => {
        const antes = listaViva.current;
        const ya = new Set(antes.map((m) => m.id));
        const delServidor = new Map(r.mensajes.map((m) => [m.id, m]));
        // Solo entra lo de WhatsApp: lo de la app ya lo pinta quien lo mandó
        const nuevos = r.mensajes.filter((m) => m.porWhatsapp && !ya.has(m.id));
        // Lo que ya estaba se pone al día (una tarjeta que se contestó con «sí» por WhatsApp)
        setMensajes((ms) => juntar(ms.map((m) => delServidor.get(m.id) ?? m), nuevos));
        const ultimo = r.mensajes[r.mensajes.length - 1];
        const espera = ultimo && !ultimo.deLalan && ultimo.porWhatsapp ? PENSANDO_POR_WHATSAPP_MS - (Date.now() - new Date(ultimo.creadoEn).getTime()) : 0;
        setPensandoPorWhatsapp(espera > 0);
        window.clearTimeout(apagar);
        if (espera > 0) apagar = window.setTimeout(() => setPensandoPorWhatsapp(false), espera);
        if (!nuevos.length) return;
        if (enBurbuja && nuevos.some((m) => m.deLalan)) setSinLeer(true);
        if (alFinal.current) bajar();
        else if (nuevos.some((m) => m.deLalan)) setNuevoDeLalan(true);
      }).catch(() => undefined).finally(() => {
        pidiendo = false;
        if (otraVez) { otraVez = false; traer(); }
      });
    };
    const fuera = alRecibir('lalan:cambio', traer);
    // Si el teléfono durmió y se perdió la señal, al volver se pone al día
    const alVolver = () => { if (document.visibilityState === 'visible') traer(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { fuera(); document.removeEventListener('visibilitychange', alVolver); window.clearTimeout(apagar); };
  }, [abierta]); // eslint-disable-line react-hooks/exhaustive-deps

  const escucha = useEscucha({
    esperaMs: msDePausa(pausa, aj),
    ajustes: ajustesLalan,
    contexto: contextoDeAudio,
    onFrase: (audio) => preguntarConVozRef.current(audio),
    // Si la escucha se abrió sola y no dijo nada, se cierra sin quejarse
    onNada: (sola) => {
      setModo('reposo');
      if (sola) return;
      setError(hayRuido.current
        ? 'Hay mucho ruido y no te escuché. Acerca el teléfono a la boca, o escríbeme.'
        : 'No te escuché. Toca la esfera y háblame.');
    },
    onError: (m) => { setModo('reposo'); setError(m); },
  });

  /**
   * Lo dicho va al servidor (se pasa a texto allá). Su burbuja sale de una vez
   * con puntitos. `interrumpio`: lo dijo encima de Lalan, que sigue en pausa:
   * si no era nada ("ajá", un ruido), ella sigue donde iba.
   */
  preguntarConVozRef.current = async (audio: Blob, interrumpio = false) => {
    contarUsoDeVoz();
    setModo('pensando');
    const pintado = pintar('', true);
    const f = new FormData();
    const ext = audio.type.includes('webm') ? 'webm' : audio.type.includes('ogg') ? 'ogg' : 'm4a';
    f.append('audio', audio, `pregunta.${ext}`);
    if (interrumpio) f.append('interrumpio', '1');
    try {
      const r = await subirArchivo<Respuesta>('/asistente/voz', f);
      if (interrumpio && r.seguir) {
        despintar(pintado);
        seguirLalan();
        setModo('hablando');
        armarOido(decires.current);
        return;
      }
      // Lo que decía antes ya no sigue
      if (interrumpio) { decires.current++; callarLalan(); }
      recibir(r, true, pintado);
    } catch (e) {
      despintar(pintado);
      if (interrumpio) { decires.current++; callarLalan(); }
      fallo(e);
    }
  };

  useEffect(() => { if (escucha.estado === 'escuchando') setModo('escuchando'); }, [escucha.estado]);
  /** La esfera se mueve con quien habla: con la escucha de siempre o hablándole encima a Lalan */
  const nivelEsfera = escucha.estado === 'escuchando' ? escucha.nivel : nivelOido;
  hayRuido.current = escucha.ruidoso;

  escucharSola.current = () => {
    setModo('escuchando');
    if (!callada) tonoEscucho();
    void escucha.empezar(true);
  };

  /**
   * La pastilla de ayuda aparece suave cuando cambia algo (empieza a escuchar,
   * piensa, la silencian) y se desvanece sola: no se queda haciendo ruido
   * visual. A quien ya la usó varias veces ni siquiera le dice "toca la esfera".
   */
  const [pastilla, setPastilla] = useState<string | null>(null);
  const silencioAnterior = useRef(callada);
  useEffect(() => {
    if (!abierta) { setPastilla(null); return; }
    const cambioSilencio = silencioAnterior.current !== callada;
    silencioAnterior.current = callada;
    const sabe = usosDeVoz() >= YA_SABE_TRAS;
    const t = cambioSilencio
      ? (callada ? 'En silencio: te respondo solo por escrito' : 'Vuelvo a hablar en voz alta')
      : sabe ? TEXTO_ESTADO[modo].sabe : TEXTO_ESTADO[modo].nueva;
    setPastilla(t);
    if (!t) return;
    // "Pensando…" se queda mientras piensa; lo demás se va solo
    if (modo === 'pensando' && !cambioSilencio) return;
    const id = window.setTimeout(() => setPastilla(null), PASTILLA_MS);
    return () => window.clearTimeout(id);
  }, [modo, callada, abierta]);

  const tocarEsfera = () => {
    setError('');
    if (modo === 'pensando') return;
    if (escucha.estado === 'escuchando') { escucha.terminar(true); return; }
    // Tocar mientras se le habla encima: se deja de vigilar y se escucha como siempre
    soltarOido();
    decires.current++;
    // Primero se calla del todo y después se abre el micrófono: en el iPhone,
    // si la voz sigue activa al abrirlo, la grabación puede salir muda
    const hablaba = lalanHablando();
    callarLalan();
    prepararAudio();
    conVoz.current = true;
    setEscribiendo(false);
    setModo('escuchando');
    if (!callada) tonoEscucho();
    window.setTimeout(() => void escucha.empezar(), hablaba ? 250 : 0);
  };

  const enviarTexto = (e: React.FormEvent) => {
    e.preventDefault();
    void enviar(texto);
  };

  /** Mandarle algo por escrito (lo tecleado o una sugerencia) */
  const enviar = async (escrito: string) => {
    const t = escrito.trim();
    if (!t || modo === 'pensando') return;
    soltarOido();
    decires.current++;
    callarLalan();
    if (!callada) despertarVoz();
    conVoz.current = false;
    setTexto('');
    setError('');
    setModo('pensando');
    const pintado = pintar(t, false);
    try { recibir(await api.post<Respuesta>('/asistente/mensaje', { texto: t }), true, pintado); }
    catch (err) {
      // No se perdió lo escrito: vuelve al cuadro para mandarlo otra vez
      despintar(pintado);
      setTexto((ahora) => ahora || t);
      fallo(err);
    }
  };

  /**
   * Dejar de escuchar sin cerrar a Lalan ni quitar el permiso: suelta el
   * micrófono y no se vuelve a abrir solo hasta que toque la esfera otra vez.
   */
  const dejarDeEscuchar = () => {
    conVoz.current = false;
    escucha.terminar(false);
    if (oido.current) { soltarOido(); decires.current++; callarLalan(); }
    setModo('reposo');
  };

  const resolver = async (a: Accion, confirmar: boolean) => {
    callarLalan();
    setResolviendo(a.id);
    setError('');
    try { recibir(await api.post<Respuesta>(`/asistente/acciones/${a.id}`, { confirmar })); } catch (e) { fallo(e); }
    finally { setResolviendo(null); }
  };

  const verChat = (id: string) => {
    minimizar();
    navigateTo('chats');
    setActiveConversationId(id);
  };

  /** Un pedido de Compras: Lalan se hace burbuja y Compras lo abre */
  const abrirPedido = (id: string) => {
    minimizar();
    try { sessionStorage.setItem(ABRIR_PEDIDO, id); } catch { /* nada */ }
    navigateTo('compras');
    window.dispatchEvent(new Event(EVENTO_ABRIR_PEDIDO));
  };

  /** La factura de lo que compró: Compras abre «Pásale la factura a Lalan» (foto o PDF) */
  const pasarFactura = () => {
    minimizar();
    try { sessionStorage.setItem(ABRIR_FACTURA, '1'); } catch { /* nada */ }
    navigateTo('compras');
    window.dispatchEvent(new Event(EVENTO_ABRIR_FACTURA));
  };

  /** Un botón de «Tu día»: Lalan se hace burbuja y la app abre lo que es */
  const irDesdeTuDia = (destino: { ir: string; aviso?: string | null; conversacion?: string | null }) => {
    minimizar();
    irA(destino);
  };
  /** «Recuérdame…»: el teclado abierto con eso ya escrito */
  const escribirDesdeTuDia = (t: string) => {
    escucha.terminar(false);
    setEscribiendo(true);
    setTexto(t);
    window.setTimeout(() => (cuadro.current ?? entrada.current)?.focus(), 50);
  };

  /** "Llévame": Lalan se hace burbuja (sigue oyendo) y la app señala dónde tocar */
  const llevame = (g: GuiaTarjeta) => {
    minimizar();
    iniciarGuia(g.id, g.sedeId, g.sede);
  };

  /** A la burbuja: la pantalla se va, la charla sigue (voz, micrófono y animación) */
  const minimizar = () => {
    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const estilo = estiloMinimizar();
    const destino = destinoBurbuja();
    const esfera = esferaVista.current?.getBoundingClientRect();
    const vuela = estilo === 'esfera' && !!esfera?.width && !quieto;
    setSalida(quieto ? null : salidaHaciaBurbuja(estilo, destino));
    setViaje(vuela && esfera ? { de: esfera, a: destino } : null);
    setLlegoVolando(vuela);
    setConGenio(estilo === 'genio' && !quieto);
    window.clearTimeout(tAterriza.current);
    if (!quieto) {
      // En el genio la esfera ya está en su sitio y se lo traga; en los demás aparece al llegar
      setAterrizando(estilo !== 'genio');
      tAterriza.current = window.setTimeout(() => { setAterrizando(false); setViaje(null); setConGenio(false); }, DURACION_MINIMIZAR[estilo]);
    }
    setMenu(false);
    setEscribiendo(false);
    setAbierta(false);
    ponerBurbuja(true);
  };

  /** Cerrarla del todo: se calla, suelta el micrófono y vuelve el botón de siempre */
  const cerrar = () => {
    setSalida(null);
    setViaje(null);
    setAterrizando(false);
    setLlegoVolando(false);
    setConGenio(false);
    ponerBurbuja(false);
    sesionViva.current = false;
    sesion.current++;
    setSinLeer(false);
    soltarOido();
    decires.current++;
    callarLalan();
    escucha.terminar(false);
    setMenu(false);
    setAbierta(false);
    setModo('reposo');
    soltarAudio();
  };

  /** «Escuchar de nuevo»: lo dice otra vez (con el audio guardado si ya llegó); tocar mientras suena lo calla */
  const escucharDeNuevo = (m: Mensaje) => {
    if (repitiendo === m.id && modo === 'hablando') {
      soltarOido(); decires.current++; callarLalan(); setRepitiendo(null); setModo('reposo');
      return;
    }
    soltarOido();
    despertarVoz();
    void decir(m.texto, m.id);
  };

  /** 👍 / 👎: si le sirvió la respuesta (tocar otra vez lo quita) */
  const calificar = async (id: string, util: boolean | null) => {
    const antes = mensajes.find((m) => m.id === id)?.util ?? null;
    setMensajes((ms) => ms.map((m) => (m.id === id ? { ...m, util } : m)));
    try { await api.put(`/asistente/mensajes/${id}/util`, { util }); }
    catch { setMensajes((ms) => ms.map((m) => (m.id === id ? { ...m, util: antes } : m))); }
  };

  const empezarDeNuevo = async () => {
    setMenu(false);
    callarLalan();
    try { await api.delete('/asistente'); setMensajes([]); setDias([]); } catch (e) { fallo(e); }
  };

  const cambiarCallada = () => {
    const nueva = !callada;
    calladaAhora.current = nueva;
    setCallada(nueva);
    callarSiempre(nueva);
    // Silenciar NO apaga el micrófono: solo que Lalan no hable. Si está escuchando, sigue escuchando
    if (nueva) { soltarOido(); decires.current++; callarLalan(); setModo((m) => (m === 'hablando' ? 'reposo' : m)); }
    else despertarVoz();
  };

  const elegirVoz = (nombre: string) => {
    guardarVoz(nombre);
    setVozActual(nombre);
    void decirComoLalan('Hola, así sueno yo.');
  };

  if (!puedeHablarConLalan(currentUser?.role)) return null;

  // Cómo se pinta un mensaje: en el panel de la computadora y en el teléfono (hoy y los días anteriores)
  const elegirBusqueda = (r: ResultadoBusqueda) => {
    setBuscando(false);
    if (r.dia === hoy || !hoy) {
      const el = lista.current?.querySelector<HTMLElement>(`[data-mensaje="${r.id}"]`);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); resaltar(el); }
      return;
    }
    setIrAlBuscado({ dia: r.dia, mensaje: r.id, vez: Date.now() });
  };

  const pintarPanel = (m: Mensaje) => (
                    m.deLalan ? (
                      <div key={m.id} data-mensaje={m.id} className="flex gap-3 max-w-[88%] scroll-mt-6 rounded-3xl">
                        <span className="mt-1 w-8 h-8 shrink-0 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center"><Sparkles className="w-4 h-4" /></span>
                        <div className="min-w-0 space-y-2">
                          <div className="px-5 py-3.5 rounded-3xl rounded-tl-lg bg-white/90 dark:bg-neutral-800/80 border border-white/80 dark:border-white/5 shadow-sm">
                            <p className="text-[0.9844rem] leading-relaxed text-slate-800 dark:text-neutral-100 whitespace-pre-line">{m.texto}</p>
                          </div>
                          {m.accion && <Tarjeta accion={m.accion} ocupada={resolviendo === m.accion.id} onResolver={resolver} onVerChat={verChat} onLlevame={llevame} onFallo={fallo} onAbrirPedido={abrirPedido} onIr={irDesdeTuDia} />}
                          <div className="pl-2 flex items-center gap-1"><Hora iso={m.creadoEn} />{m.porWhatsapp && <span className="inline-flex items-center gap-0.5 text-[0.6875rem] text-emerald-600 dark:text-emerald-400"><MessageCircle className="w-3 h-3" aria-hidden="true" />WhatsApp</span>}<Calificar util={m.util ?? null} onCambio={(u) => void calificar(m.id, u)} /><OirYCopiar texto={m.texto} sonando={repitiendo === m.id && modo === 'hablando'} onOir={() => escucharDeNuevo(m)} /></div>
                        </div>
                      </div>
                    ) : (
                      <div key={m.id} data-mensaje={m.id} className="flex flex-col items-end gap-1 scroll-mt-6 rounded-3xl">
                        <div className={`max-w-[75%] px-5 py-3 rounded-3xl rounded-br-lg bg-[var(--primary)] text-white text-[0.9375rem] leading-snug shadow-md shadow-[var(--primary)]/20 transition-opacity ${m.enviando ? 'opacity-80' : ''}`}>
                          {m.porWhatsapp && <MessageCircle className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5 opacity-80" aria-label="Por WhatsApp" />}{m.porVoz && <Mic className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5 opacity-80" aria-label="Dicho con la voz" />}
                          {m.enviando && !m.texto ? <PasandoATexto /> : m.texto}
                        </div>
                        {!m.enviando && <Hora iso={m.creadoEn} className="pr-2" />}
                      </div>
                    )
                  );
  const pintarMovil = (m: Mensaje) => (
                m.deLalan ? (
                  <div key={m.id} data-mensaje={m.id} className="space-y-2.5 max-w-[92%] scroll-mt-6 rounded-3xl">
                    <p className={`${escribiendo ? 'text-[0.96875rem] leading-[1.55]' : 'text-[1.0625rem] leading-relaxed'} text-slate-800 dark:text-neutral-100 whitespace-pre-line`}>{m.texto}</p>
                    {m.accion && <Tarjeta accion={m.accion} ocupada={resolviendo === m.accion.id} onResolver={resolver} onVerChat={verChat} onLlevame={llevame} onFallo={fallo} onAbrirPedido={abrirPedido} onIr={irDesdeTuDia} />}
                    <div className="flex items-center gap-1"><Hora iso={m.creadoEn} />{m.porWhatsapp && <span className="inline-flex items-center gap-0.5 text-[0.6875rem] text-emerald-600 dark:text-emerald-400"><MessageCircle className="w-3 h-3" aria-hidden="true" />WhatsApp</span>}<Calificar util={m.util ?? null} onCambio={(u) => void calificar(m.id, u)} /><OirYCopiar texto={m.texto} sonando={repitiendo === m.id && modo === 'hablando'} onOir={() => escucharDeNuevo(m)} /></div>
                  </div>
                ) : (
                  <div key={m.id} data-mensaje={m.id} className="flex flex-col items-end gap-1 scroll-mt-6 rounded-3xl">
                    <div className={`max-w-[85%] px-4 py-2.5 rounded-3xl rounded-br-lg bg-[var(--primary)] text-white text-[0.9375rem] leading-snug transition-opacity ${m.enviando ? 'opacity-80' : ''}`}>
                      {m.porWhatsapp && <MessageCircle className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5 opacity-80" aria-label="Por WhatsApp" />}{m.porVoz && <Mic className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5 opacity-80" aria-label="Dicho con la voz" />}
                      {m.enviando && !m.texto ? <PasandoATexto /> : m.texto}
                    </div>
                    {!m.enviando && <Hora iso={m.creadoEn} className="pr-2" />}
                  </div>
                )
              );

  return (
    <>
    <BurbujaLalan visible={!abierta && !aterrizando && (burbuja || (!grande && !activeConversationId && !esferaGuardada))} sinEntrada={llegoVolando} tragando={conGenio} viva={burbuja} modo={modo} nivel={nivelEsfera} pulso={pulso} cierre={escucha.cierre}
      sinLeer={sinLeer} onAbrir={abrirLalan} onCerrar={() => { if (burbuja) cerrar(); else setEsferaGuardada(true); }} />
    {/* «La esfera vuela»: la esfera de la pantalla viaja hasta donde vive la burbuja */}
    {viaje && (
      <motion.div aria-hidden="true" className="fixed left-0 top-0 z-[420] pointer-events-none"
        style={{ width: viaje.de.width, height: viaje.de.height }}
        initial={{ x: viaje.de.left, y: viaje.de.top, scale: 1 }}
        animate={{ x: viaje.a.cx - viaje.de.width / 2, y: viaje.a.cy - viaje.de.height / 2, scale: viaje.a.tam / viaje.de.width }}
        transition={{ duration: DURACION_MINIMIZAR.esfera / 1000, ease: [0.32, 0.72, 0, 1] }}>
        <EsferaLalan modo={modo} nivel={nivelEsfera} pulso={pulso} tamano={Math.round(viaje.de.width)} />
      </motion.div>
    )}
    {/* Genio: la app se oscurece un poco y se aclara mientras Lalan entra en la burbuja */}
    <AnimatePresence>
      {conGenio && (
        <motion.div key="velo-genio" aria-hidden="true" className="fixed inset-0 z-[299] bg-black pointer-events-none"
          initial={{ opacity: 0.3 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }}
          transition={{ duration: DURACION_MINIMIZAR.genio / 1000, ease: 'easeIn' }} />
      )}
    </AnimatePresence>
    {/* La sombra va aquí afuera: si fuera en la pantalla, su propio recorte la borraría */}
    <div className="fixed inset-0 z-[300] pointer-events-none [&>*]:pointer-events-auto"
      style={{ filter: !conGenio ? undefined : document.documentElement.classList.contains('dark')
        // En oscuro una sombra negra no se ve: va un filo claro y un brillo del color de la marca
        ? 'drop-shadow(0 0 1px rgba(255,255,255,0.55)) drop-shadow(0 0 14px color-mix(in srgb, var(--primary) 45%, transparent))'
        : 'drop-shadow(0 0 1px rgba(0,0,0,0.35)) drop-shadow(0 22px 30px rgba(0,0,0,0.45))' }}>
    <AnimatePresence custom={salida}>
      {abierta && (
        <motion.div
          key="lalan"
          role="dialog" aria-modal="true" aria-label="Lalan"
          custom={salida}
          variants={{ salir: (s: TargetAndTransition | null) => s ?? { opacity: 0, transition: { duration: 0.2 } } }}
          initial={aparecer?.initial ?? { opacity: 0 }} animate={aparecer?.animate ?? { opacity: 1 }} exit="salir"
          transition={{ duration: 0.2 }}
          // Con el teclado abierto, sin desenfoque: en el iPhone una capa fija con desenfoque
          // a veces no se repinta al moverse con el teclado y deja un hueco encima
          className={`fixed inset-0 z-[300] flex flex-col text-slate-900 dark:text-neutral-100 ${conTeclado ? '' : 'backdrop-blur-2xl'} ${fondoQuiosco ? 'bg-[#fbf7f8] dark:bg-[#0c0a0b]' : conTeclado ? 'bg-slate-50 dark:bg-neutral-950' : 'bg-slate-50/90 dark:bg-neutral-950/92'}`}
          style={vista && conTeclado
            // Encima del teclado: el teclado ya tapa la raya de abajo del iPhone
            ? { top: vista.arriba, height: vista.alto, bottom: 'auto', paddingTop: 'max(env(safe-area-inset-top, 0px), 12px)', paddingBottom: 4 }
            : { paddingTop: 'max(env(safe-area-inset-top, 0px), 12px)', paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 12px)' }}
        >
          {/* El del quiosco: manchas de color que se mueven despacio */}
          {fondoQuiosco && <FondoVivo />}
          {/* Dibujitos de salón, del color de la marca (como el fondo de WhatsApp) */}
          {!fondoQuiosco && aj.papelTapiz && aj.intensidadPapel > 0 && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none"
              style={{
                backgroundColor: 'var(--primary)', opacity: aj.intensidadPapel / 100,
                WebkitMaskImage: `url("${PAPEL_TAPIZ_SALON}")`, maskImage: `url("${PAPEL_TAPIZ_SALON}")`,
                WebkitMaskSize: `${aj.tamanoPapel}px`, maskSize: `${aj.tamanoPapel}px`, WebkitMaskRepeat: 'repeat', maskRepeat: 'repeat',
              }} />
          )}
          <div className={`relative w-full ${grande ? 'max-w-6xl' : 'max-w-2xl'} mx-auto flex-1 min-h-0 flex flex-col`}>
            {/* Arriba */}
            <div className="flex items-center justify-between px-4 h-12 shrink-0">
              <div className="w-24 flex">
                {/* Cerrar del todo (para dejarla a mano está Minimizar) */}
                <button type="button" onClick={cerrar} aria-label="Cerrar a Lalan" title="Cerrar" className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800 cursor-pointer">
                  <X className="w-5.5 h-5.5" />
                </button>
                {/* En la PC, Minimizar va junto a Cerrar, como en las ventanas */}
                {grande && (
                  <button type="button" onClick={minimizar} aria-label="Minimizar a Lalan" title="Minimizar: Lalan sigue contigo en una burbuja"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800 cursor-pointer">
                    <Minimize2 className="w-5 h-5" />
                  </button>
                )}
              </div>
              {/* En PC el nombre ya está en el panel de la conversación */}
              {escribiendo && !grande ? (
                // Escribiendo, la esfera sube aquí (chiquita y viva): abajo queda todo para el texto
                <button ref={esferaVista} type="button" onClick={tocarEsfera} aria-label="Hablarle con la voz" title="Toca para hablarle"
                  className="flex items-center gap-2 min-w-0 rounded-full pr-2 cursor-pointer">
                  <EsferaLalan modo={modo} nivel={nivelEsfera} pulso={pulso} tamano={30} />
                  <span className="text-left leading-tight">
                    <span className="block text-[0.9375rem] font-bold tracking-tight">Lalan</span>
                    <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">{modo === 'pensando' ? 'Pensando…' : modo === 'hablando' ? 'Respondiendo…' : 'Toca para hablarle'}</span>
                  </span>
                </button>
              ) : (
                <span className={`text-[0.9375rem] font-bold tracking-tight ${grande ? 'invisible' : ''}`}>Lalan</span>
              )}
              <div className="relative w-24 flex justify-end gap-1">
                {/* Silencio con un toque: de noche, en una reunión… Lalan responde solo por escrito */}
                <button type="button" onClick={cambiarCallada} aria-pressed={callada}
                  aria-label={callada ? 'Lalan en silencio: tocar para que vuelva a hablar' : 'Silenciar a Lalan (solo texto)'}
                  title={callada ? 'En silencio' : 'Silenciar'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors ${callada
                    ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                    : 'text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800'}`}>
                  {callada ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
                <button type="button" onClick={() => setMenu((m) => !m)} aria-label="Opciones de Lalan" aria-expanded={menu}
                  className="w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800 cursor-pointer">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
                {menu && (
                  <div className="absolute right-0 top-11 z-10 w-72 max-h-[75vh] overflow-y-auto rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-xl p-2 text-[0.875rem]">
                    {uso && <LoQueQueda uso={uso} />}
                    <button type="button" onClick={() => { setMenu(false); setBuscando(true); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                      <Search className="w-4 h-4 text-[var(--primary)]" />
                      <span className="flex-1">Buscar en lo que hablamos</span>
                    </button>
                    <button type="button" onClick={() => { setMenu(false); setVerPlanes(true); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                      <FileText className="w-4 h-4 text-[var(--primary)]" />
                      <span className="flex-1">Mis planes</span>
                    </button>
                    <button type="button" onClick={cambiarCallada} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                      {callada ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-[var(--primary)]" />}
                      <span className="flex-1">{callada ? 'Solo texto (sin voz)' : 'Lalan responde en voz alta'}</span>
                    </button>
                    {!callada && (
                      <button type="button" onClick={() => { const n = !seguir; setSeguirAqui(n); guardarSeguirEscuchando(n); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                        <Mic className={`w-4 h-4 ${seguir ? 'text-[var(--primary)]' : 'text-slate-500'}`} />
                        <span className="flex-1">Seguir escuchando cuando Lalan termina</span>
                        <span className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${seguir ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-neutral-700'}`} aria-hidden="true">
                          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${seguir ? 'left-[18px]' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    {/* Hablarle encima: Lalan se pausa y, si no le dijeron nada, sigue (Plataforma lo puede apagar para todos) */}
                    {!callada && aj.interrumpirConVoz && (
                      <button type="button" onClick={() => { const n = !interrumpir; setInterrumpirAqui(n); guardarInterrumpir(n); if (!n) soltarOido(); }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                        <MessageSquareText className={`w-4 h-4 ${interrumpir ? 'text-[var(--primary)]' : 'text-slate-500'}`} />
                        <span className="flex-1">Interrumpirla hablándole</span>
                        <span className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${interrumpir ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-neutral-700'}`} aria-hidden="true">
                          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${interrumpir ? 'left-[18px]' : 'left-0.5'}`} />
                        </span>
                      </button>
                    )}
                    <ElegirEsfera />
                    {/* Cómo se va a la burbuja: cada quien elige en su aparato (el genio, si no elige) */}
                    <div className="px-3 pt-2 pb-1">
                      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Efecto al minimizar</div>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-800">
                        {ESTILOS_MINIMIZAR.map((e, i) => (
                          <button key={e.id} type="button" onClick={() => { guardarEstiloMinimizar(e.id); setEstiloMin(e.id); }} aria-pressed={estiloMin === e.id}
                            className={`py-1.5 px-2 rounded-lg text-[0.75rem] font-semibold text-left cursor-pointer ${estiloMin === e.id ? 'bg-white dark:bg-neutral-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500'}`}>
                            {i + 1}. {e.nombre}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="px-3 pt-2 pb-1">
                      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Cuánto espero cuando te callas</div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-800">
                        {(Object.keys(NOMBRE_PAUSA) as Pausa[]).map((p) => (
                          <button key={p} type="button" onClick={() => { setPausaAqui(p); guardarPausa(p); }} aria-pressed={pausa === p}
                            className={`py-1.5 rounded-lg text-[0.8125rem] font-semibold cursor-pointer ${pausa === p ? 'bg-white dark:bg-neutral-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500'}`}>
                            {NOMBRE_PAUSA[p]}
                          </button>
                        ))}
                      </div>
                      <div className="text-[0.6875rem] text-slate-400 mt-1">{(msDePausa(pausa, aj) / 1000).toLocaleString('es-DO')} segundos de silencio y te respondo.</div>
                    </div>
                    {/* La voz natural (de pago) solo aparece si Plataforma la tiene encendida */}
                    {aj.motorVoz !== 'aparato' && !callada && (
                      <div className="px-3 pt-2 pb-1">
                        <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Voz natural</div>
                        <div className="max-h-52 overflow-y-auto -mx-1">
                          {(aj.motorVoz === 'aura2' ? VOCES_AURA : [null]).map((aura) => {
                            const id = vozDeNube(aura);
                            const elegida = vozActual === id || (aura === aj.vozAura && vozActual === vozDeNube(null));
                            return (
                              <button key={id} type="button" onClick={() => elegirVoz(id)}
                                className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                                <span className="w-4 shrink-0">{elegida && <Check className="w-4 h-4 text-[var(--primary)]" />}</span>
                                <span className="flex-1 truncate">{aura ? aura[0].toUpperCase() + aura.slice(1) : 'Voz de la nube'}</span>
                                {aura === aj.vozAura && <span className="text-[0.6875rem] text-slate-400 shrink-0">la de siempre</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {voces.length > 0 && !callada && (
                      <div className="px-3 pt-2 pb-1">
                        <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400 mb-1.5">{aj.motorVoz !== 'aparato' ? 'Voz del teléfono (gratis)' : 'Voz en este aparato'}</div>
                        <div className="max-h-52 overflow-y-auto -mx-1">
                          {voces.map((v) => (
                            <button key={v.name} type="button" onClick={() => elegirVoz(v.name)}
                              className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                              <span className="w-4 shrink-0">{vozActual === v.name && <Check className="w-4 h-4 text-[var(--primary)]" />}</span>
                              <span className="flex-1 truncate">{v.name}</span>
                              <span className="text-[0.6875rem] text-slate-400 shrink-0">{v.lang}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <button type="button" onClick={() => void empezarDeNuevo()} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-left cursor-pointer">
                      <RotateCcw className="w-4 h-4 text-slate-500" /> <span>Empezar de nuevo</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {grande ? (
            <div className="flex-1 min-h-0 grid grid-cols-[minmax(320px,400px)_1fr] gap-5 px-6 pt-2 pb-1">
              {/* Izquierda: Lalan. La esfera es la protagonista, con su estado siempre a la vista */}
              {/* En la PC el panel de la esfera lleva «Tu día» siempre a la vista; el chat queda para conversar */}
              <aside className={`${VIDRIO} flex flex-col gap-4 p-6 min-h-0`}>
                <div className="flex items-center gap-4 shrink-0">
                  <button ref={esferaVista} type="button" onClick={tocarEsfera} aria-label={modo === 'escuchando' ? 'Ya terminé' : 'Hablarle a Lalan'}
                    className="relative rounded-full cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                    <EsferaLalan modo={modo} nivel={nivelEsfera} pulso={pulso} tamano={96} />
                    {modo === 'escuchando' && escucha.cierre > 0 && (
                      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
                        <circle cx="50" cy="50" r="40" fill="none" stroke="var(--primary)" strokeOpacity="0.9" strokeWidth="2.5" strokeLinecap="round"
                          strokeDasharray={`${escucha.cierre * 251.3} 251.3`} />
                      </svg>
                    )}
                  </button>
                  <div className="min-w-0 space-y-0.5" role="status">
                    <p className="text-[1.0625rem] font-bold tracking-tight leading-snug">
                      {callada && modo === 'reposo' ? 'En silencio' : modo === 'reposo' ? 'Toca la esfera y háblame' : TEXTO_ESTADO[modo].sabe ?? TEXTO_ESTADO[modo].nueva}
                    </p>
                    <p className="text-[0.8125rem] text-slate-500 dark:text-neutral-400 leading-snug">
                      {modo === 'escuchando' ? 'Cuando te calles te respondo; o toca la esfera.'
                        : modo === 'hablando' ? 'Toca la esfera para interrumpirme.'
                        : modo === 'pensando' ? 'Revisando tu salón…'
                        : callada ? 'Te respondo solo por escrito.' : 'O escríbeme en el panel de la derecha.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-3 empty:hidden">
                <AnimatePresence>
                  {modo === 'escuchando' && <BotonDejarDeEscuchar key="dejar" onClick={dejarDeEscuchar} />}
                </AnimatePresence>
                <AnimatePresence>
                  {error && (
                    <motion.p key={error} role="alert" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
                      className="max-w-xs text-[0.8125rem] font-medium leading-snug text-amber-800 dark:text-amber-200 px-3.5 py-2 rounded-2xl bg-amber-50/90 dark:bg-amber-950/70 border border-amber-200/80 dark:border-amber-900/60">
                      {error}
                    </motion.p>
                  )}
                </AnimatePresence>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-2 space-y-4 scroll-fino">
                  <TuDiaLalan variante="panel" onIr={irDesdeTuDia} onPreguntar={(t) => void enviar(t)} onEscribir={escribirDesdeTuDia} />
                {!mensajes.length && !cargando && (
                  <div className="w-full space-y-2 pt-2">
                    <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">Puedes preguntarme</p>
                    {SUGERENCIAS.map((q) => (
                      <button key={q} type="button" onClick={() => void enviar(q)} disabled={modo === 'pensando'}
                        className="w-full px-4 py-2.5 rounded-2xl bg-white/80 dark:bg-neutral-800/70 hover:bg-white dark:hover:bg-neutral-800 border border-white/70 dark:border-white/5 text-[0.875rem] font-medium text-left shadow-sm cursor-pointer transition-colors disabled:opacity-50">
                        {q}
                      </button>
                    ))}
                  </div>
                )}
                </div>
              </aside>

              {/* Derecha: la conversación, en su panel, con el cuadro para escribir siempre a mano */}
              <section className={`${VIDRIO} relative flex flex-col min-h-0 overflow-hidden`}>
                <div className="flex items-center gap-3 px-6 h-16 shrink-0 border-b border-black/5 dark:border-white/5">
                  <span className="w-9 h-9 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center"><Sparkles className="w-4.5 h-4.5" /></span>
                  <div className="leading-tight">
                    <div className="text-[0.9375rem] font-bold">Lalan</div>
                    <div className="text-[0.75rem] text-slate-500 dark:text-neutral-400 flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${modo === 'pensando' ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
                      {modo === 'pensando' ? 'Pensando…' : 'Tu asistente, al día con tu salón'}
                    </div>
                  </div>
                  <button type="button" onClick={() => setBuscando(true)} aria-label="Buscar en lo que hablamos" title="Buscar en lo que hablamos"
                    className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-xl text-[0.8125rem] font-semibold text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors">
                    <Search className="w-4 h-4" /> Buscar
                  </button>
                </div>
                <div ref={lista} aria-live="polite"
                  onScroll={(e) => alMoverLista(e.currentTarget)}
                  className="flex-1 min-h-0 overflow-y-auto px-6 py-6 space-y-6 scroll-fino">
                  <div className="max-w-2xl"><DiasAnteriores hoy={hoy} dias={dias} pintar={pintarPanel} lista={lista} espacio="space-y-6" irA={irAlBuscado} /></div>
                  {cargando && !mensajes.length && (
                    <div className="flex justify-center py-10 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
                  )}
                  {!cargando && !mensajes.length && (
                    <div className="py-10 flex flex-col items-center justify-center text-center gap-2 text-slate-500 dark:text-neutral-400">
                      <p className="text-2xl font-bold tracking-tight text-slate-800 dark:text-neutral-100">¿En qué te ayudo?</p>
                      <p className="text-[0.9375rem] max-w-md" style={{ textWrap: 'balance' }}>Háblame con la esfera o escríbeme aquí abajo. Conozco tu agenda, tu caja, tus chats y tu inventario.</p>
                    </div>
                  )}
                  {mensajes.map(pintarPanel)}
                  {(modo === 'pensando' || pensandoPorWhatsapp) && (
                    <div className="flex gap-3">
                      <span className="w-8 h-8 shrink-0 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center"><Sparkles className="w-4 h-4" /></span>
                      <div className="px-5 py-4 rounded-3xl rounded-tl-lg bg-white/90 dark:bg-neutral-800/80 border border-white/80 dark:border-white/5 flex gap-1.5" aria-label="Lalan está pensando">
                        {[0, 1, 2].map((i) => (
                          <motion.span key={i} className="w-2 h-2 rounded-full bg-[var(--primary)]/60"
                            animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <AnimatePresence>
                  {(lejosDeHoy || nuevoDeLalan) && (
                    <motion.button type="button" onClick={bajar} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                      className="absolute left-1/2 -translate-x-1/2 bottom-24 z-[1] min-h-[40px] px-4 rounded-full bg-[var(--primary)] text-white text-[0.8125rem] font-semibold shadow-lg shadow-[var(--primary)]/25 inline-flex items-center gap-1.5 cursor-pointer">
                      <ArrowDown className="w-4 h-4" /> {nuevoDeLalan ? 'Nuevo mensaje de Lalan' : 'Volver a hoy'}
                    </motion.button>
                  )}
                </AnimatePresence>
                <AnimatePresence>{buscando && grande && <BuscarLalan hoy={hoy} onCerrar={() => setBuscando(false)} onElegir={elegirBusqueda} />}</AnimatePresence>
                <form onSubmit={enviarTexto} className="shrink-0 p-4 border-t border-black/5 dark:border-white/5">
                  <div className="flex items-center gap-2 p-1.5 pl-5 rounded-2xl bg-white/90 dark:bg-neutral-800/80 border border-white/80 dark:border-white/5 shadow-sm focus-within:ring-2 focus-within:ring-[var(--primary)]">
                    <input ref={entrada} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escríbele a Lalan…"
                      onFocus={() => { if (escucha.estado === 'escuchando') escucha.terminar(false); setEscribiendo(true); }}
                      className="flex-1 min-w-0 bg-transparent py-2.5 text-[0.9375rem] focus:outline-none" />
                    {puedeFactura && (
                      <button type="button" onClick={pasarFactura} aria-label="Pasarle una factura" title="Pásale la factura de lo que compraste"
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-700">
                        <Receipt className="w-5 h-5" />
                      </button>
                    )}
                    <button type="button" onClick={tocarEsfera} aria-label="Hablarle con la voz" title="Hablarle con la voz"
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${modo === 'escuchando' ? 'bg-[var(--primary)]/15 text-[var(--primary)]' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-700'}`}>
                      <Mic className="w-5 h-5" />
                    </button>
                    <button type="submit" disabled={!texto.trim() || modo === 'pensando'} aria-label="Enviar"
                      className="w-10 h-10 rounded-xl bg-[var(--primary)] text-white flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer">
                      {modo === 'pensando' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-4.5 h-4.5" />}
                    </button>
                  </div>
                </form>
              </section>
            </div>
            ) : (
            <div className="relative flex-1 min-h-0">
            <AnimatePresence>{buscando && !grande && <BuscarLalan hoy={hoy} onCerrar={() => setBuscando(false)} onElegir={elegirBusqueda} />}</AnimatePresence>
            {/* La conversación: corre por detrás de la esfera (abajo es transparente).
                Escribiendo termina encima del campo, para que la cajita no tape el texto */}
            <div ref={lista} className={`absolute inset-0 overflow-y-auto px-5 pt-4 ${escribiendo ? 'space-y-4' : 'space-y-5'}`} aria-live="polite"
              onScroll={(e) => alMoverLista(e.currentTarget)}
              style={{
                ...(escribiendo ? { bottom: altoAbajo, paddingBottom: 12 } : { paddingBottom: altoAbajo + 8 }),
                // Arriba el texto se desvanece en vez de cortarse de golpe
                WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 20px)', maskImage: 'linear-gradient(to bottom, transparent 0, #000 20px)',
              }}>
              <DiasAnteriores hoy={hoy} dias={dias} pintar={pintarMovil} lista={lista} espacio={escribiendo ? 'space-y-4' : 'space-y-5'} irA={irAlBuscado} />
              <TuDiaLalan onIr={irDesdeTuDia} onPreguntar={(t) => void enviar(t)} onEscribir={escribirDesdeTuDia} />
              {cargando && !mensajes.length && (
                <div className="flex justify-center py-10 text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
              )}
              {!cargando && !mensajes.length && modo !== 'pensando' && (
                <div className="text-center py-10 space-y-2 text-slate-500 dark:text-neutral-400">
                  <p className="text-lg font-semibold text-slate-800 dark:text-neutral-100" style={{ textWrap: 'balance' }}>¿En qué te ayudo?</p>
                  <p className="text-[0.875rem]">Prueba: «¿Cómo se ve mi día?», «¿Quién me está esperando?» o «Dile a Ana que sí la esperamos a las 3».</p>
                </div>
              )}
              {mensajes.map(pintarMovil)}
              {pensandoPorWhatsapp && modo !== 'pensando' && (
                <div className="flex items-center gap-2 text-[0.75rem] text-slate-500 dark:text-neutral-400" aria-label="Lalan te está contestando por WhatsApp">
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <motion.span key={i} className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]/60"
                        animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
                    ))}
                  </span>
                  <span className="inline-flex items-center gap-1"><MessageCircle className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />Contestándote por WhatsApp…</span>
                </div>
              )}
            </div>
            {/* Lalan respondió mientras ella leía más arriba: un toque y baja a verlo */}
            <AnimatePresence>
              {nuevoDeLalan && (
                <motion.button type="button" onClick={bajar} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                  style={{ bottom: altoAbajo + 12 }}
                  className="absolute left-1/2 -translate-x-1/2 z-[2] min-h-[40px] px-4 rounded-full bg-[var(--primary)] text-white text-[0.8125rem] font-semibold shadow-lg shadow-[var(--primary)]/25 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <ArrowDown className="w-4 h-4" /> Nuevo mensaje de Lalan
                </motion.button>
              )}
            </AnimatePresence>

            {/* Abajo: la esfera, flotando sobre la conversación */}
            <div ref={abajo} className={`absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 pointer-events-none [&>*]:pointer-events-auto ${escribiendo
              // Escribiendo: una barra quieta pegada al teclado, como en un chat
              ? 'px-2.5 pt-1 bg-slate-50/95 dark:bg-neutral-950/95 backdrop-blur-xl border-t border-black/5 dark:border-white/5'
              : `px-5 pt-10 bg-gradient-to-t to-transparent ${fondoQuiosco
              // Sobre los colores, un velo suave: uno sólido se veía como un bloque tapando las manchas
              ? 'from-white/35 via-white/10 dark:from-black/35 dark:via-black/10'
              : 'from-slate-50/75 via-slate-50/25 dark:from-neutral-950/75 dark:via-neutral-950/25'}`}`}>
              <AnimatePresence>
                {error && (
                  <motion.p key={error} role="alert" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
                    className="max-w-sm text-center text-[0.8125rem] font-medium leading-snug text-amber-800 dark:text-amber-200 px-3.5 py-2 rounded-2xl bg-amber-50/90 dark:bg-amber-950/70 border border-amber-200/80 dark:border-amber-900/60 backdrop-blur-md shadow-sm">
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>
              {escribiendo ? (
                <form onSubmit={enviarTexto} className="w-full flex items-end gap-1 py-1.5">
                  <button type="button" onClick={tocarEsfera} aria-label="Hablarle con la voz" title="Hablarle con la voz"
                    className="w-10 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800">
                    <Mic className="w-5 h-5" />
                  </button>
                  {puedeFactura && (
                    <button type="button" onClick={pasarFactura} aria-label="Pasarle una factura" title="Pásale la factura de lo que compraste"
                      className="w-10 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800">
                      <Receipt className="w-5 h-5" />
                    </button>
                  )}
                  {/* El cuadro crece con el texto (hasta 5 líneas); a 16 px el iPhone no acerca la pantalla */}
                  <div className="flex-1 min-w-0 flex items-end rounded-[22px] bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 focus-within:border-[var(--primary)] transition-colors">
                    <textarea ref={cuadro} rows={1} value={texto} autoFocus enterKeyHint="send" placeholder="Escríbele a Lalan…"
                      onChange={(e) => setTexto(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (texto.trim() && modo !== 'pensando') void enviar(texto); } }}
                      className="flex-1 min-w-0 resize-none bg-transparent pl-4 pr-1 py-[10px] text-[16px] leading-[22px] max-h-[132px] placeholder:text-slate-400 focus:outline-none" />
                    <button type="submit" disabled={!texto.trim() || modo === 'pensando'} aria-label="Enviar"
                      className="m-[5px] w-8 h-8 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shrink-0 disabled:opacity-30 transition-opacity cursor-pointer">
                      {modo === 'pensando' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4.5 h-4.5" strokeWidth={2.5} />}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="w-full flex items-center justify-between">
                    <button type="button" onClick={minimizar} aria-label="Minimizar a Lalan" title="Minimizar"
                      className="w-11 h-11 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800 cursor-pointer">
                      <Minimize2 className="w-5 h-5" />
                    </button>
                    <div className="relative">
                    {/* La pastilla, pegada a la esfera; aparece y se desvanece suave */}
                    <AnimatePresence>
                      {pastilla && (
                        <motion.p key={pastilla} role="status"
                          initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.35, ease: 'easeOut' }}
                          className="absolute left-1/2 z-10 whitespace-nowrap text-[0.8125rem] font-medium text-slate-600 dark:text-neutral-300 px-3 py-1 rounded-full bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md shadow-sm pointer-events-none"
                          style={{ bottom: `calc(100% - ${Math.round(aj.tamanoEsfera * 0.16)}px)`, x: '-50%' }}>
                          {pastilla}
                        </motion.p>
                      )}
                    </AnimatePresence>
                    <button ref={esferaVista} type="button" onClick={tocarEsfera} aria-label={modo === 'escuchando' ? 'Ya terminé' : 'Hablarle a Lalan'}
                      className="relative rounded-full cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                      <EsferaLalan modo={modo} nivel={nivelEsfera} pulso={pulso} tamano={aj.tamanoEsfera} />
                      {/* Se llena cuando la persona se calla: se ve venir el envío y se puede seguir hablando */}
                      {modo === 'escuchando' && escucha.cierre > 0 && (
                        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
                          <circle cx="50" cy="50" r="40" fill="none" stroke="var(--primary)" strokeOpacity="0.9" strokeWidth="2.5" strokeLinecap="round"
                            strokeDasharray={`${escucha.cierre * 251.3} 251.3`} />
                        </svg>
                      )}
                    </button>
                    </div>
                    <button type="button" onClick={() => { escucha.terminar(false); setEscribiendo(true); }} aria-label="Escribirle"
                      className="w-11 h-11 rounded-full flex items-center justify-center text-slate-500 dark:text-neutral-400 hover:bg-slate-200/60 dark:hover:bg-neutral-800 cursor-pointer">
                      <Keyboard className="w-5 h-5" />
                    </button>
                  </div>
                  <AnimatePresence>
                    {modo === 'escuchando' && <BotonDejarDeEscuchar key="dejar" onClick={dejarDeEscuchar} />}
                  </AnimatePresence>
                </>
              )}
            </div>
            </div>
            )}
          </div>
        </motion.div>
      )}
      {abierta && verPlanes && <MisPlanes key="mis-planes" onCerrar={() => setVerPlanes(false)} />}
    </AnimatePresence>
    </div>
    </>
  );
};

/** Su frase hablada, mientras el servidor la pasa a texto */
const PasandoATexto: React.FC = () => (
  <span className="inline-flex gap-1 align-middle" aria-label="Pasando tu voz a texto">
    {[0, 1, 2].map((i) => (
      <motion.span key={i} className="w-1.5 h-1.5 rounded-full bg-white/90"
        animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
    ))}
  </span>
);

/** Mientras escucha, siempre a la vista: soltar el micrófono sin cerrar a Lalan */
const BotonDejarDeEscuchar: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <motion.button type="button" onClick={onClick}
    initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.25 }}
    className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[0.8125rem] font-semibold text-slate-600 dark:text-neutral-300 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm hover:bg-white dark:hover:bg-neutral-800 cursor-pointer">
    <MicOff className="w-4 h-4" /> Dejar de escucharme
  </motion.button>
);

interface Uso {
  preguntas: { usadas: number; tope: number };
  voz: { usadas: number; tope: number } | null;
  mensajesClientas: { usados: number; tope: number | null } | null;
}

/** Una barrita de "cuánto queda": verde, ámbar al 80 %, roja al acabarse */
const Barra: React.FC<{ titulo: string; usado: number; tope: number | null; queda: string }> = ({ titulo, usado, tope, queda }) => {
  const pct = tope ? Math.min(100, (usado / tope) * 100) : 0;
  const color = !tope ? 'bg-emerald-500' : pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="space-y-1">
      <div className="text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300">{titulo}</div>
      {tope !== null && (
        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
          <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(2, pct)}%` }} />
        </div>
      )}
      <div className="text-[0.6875rem] tabular-nums text-slate-500 dark:text-neutral-400 first-letter:uppercase">{queda}</div>
    </div>
  );
};

const n = (x: number) => x.toLocaleString('es-DO');

/** Lo que le queda a la dueña: preguntas a Lalan hoy, voz natural del mes y mensajes del plan */
const LoQueQueda: React.FC<{ uso: Uso }> = ({ uso }) => {
  const { preguntas, voz, mensajesClientas: m } = uso;
  const quedanPreguntas = Math.max(0, preguntas.tope - preguntas.usadas);
  return (
    <div className="px-3 pt-2 pb-3 mb-1 space-y-2.5 border-b border-slate-100 dark:border-neutral-800">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">Lo que te queda</div>
      <Barra titulo="Preguntas a Lalan hoy" usado={preguntas.usadas} tope={preguntas.tope}
        queda={quedanPreguntas ? `quedan ${n(quedanPreguntas)} de ${n(preguntas.tope)}` : 'se acabaron por hoy'} />
      {voz && (
        <Barra titulo="Voz natural este mes" usado={voz.usadas} tope={voz.tope}
          queda={voz.usadas >= voz.tope ? 'uso la del teléfono' : `quedan ~${n(Math.floor((voz.tope - voz.usadas) / 240))} respuestas`} />
      )}
      {m && (
        <Barra titulo="Mensajes a clientas (mes)" usado={m.usados} tope={m.tope}
          queda={m.tope === null ? `${n(m.usados)} · sin límite` : `quedan ${n(Math.max(0, m.tope - m.usados))} de ${n(m.tope)}`} />
      )}
    </div>
  );
};

/** "¿Se lo mando?": lo que Lalan propone hacer, con Sí / No */
/** ¿Te sirvió? Discreto: dos iconos chiquitos debajo de lo que dijo Lalan */
/** La hora de un mensaje, chiquita y gris («10:42 a. m.») */
const Hora: React.FC<{ iso: string; className?: string }> = ({ iso, className = '' }) => {
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return null;
  return (
    <time dateTime={iso} className={`text-[0.6875rem] text-slate-400 dark:text-neutral-500 tabular-nums ${className}`}>
      {f.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' })}
    </time>
  );
};

const Calificar: React.FC<{ util: boolean | null; onCambio: (u: boolean | null) => void }> = ({ util, onCambio }) => {
  const boton = (valor: boolean, Icono: typeof ThumbsUp, etiqueta: string) => {
    const activo = util === valor;
    return (
      <button type="button" aria-label={etiqueta} aria-pressed={activo} title={etiqueta}
        onClick={() => onCambio(activo ? null : valor)}
        className={`p-1.5 rounded-full cursor-pointer transition-colors ${activo
          ? valor ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' : 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
          : 'text-slate-300 hover:text-slate-500 dark:text-neutral-600 dark:hover:text-neutral-400'}`}>
        <Icono className="w-3.5 h-3.5" fill={activo ? 'currentColor' : 'none'} />
      </button>
    );
  };
  return (
    <div className="flex items-center gap-0.5 -ml-1.5 -mt-1">
      {boton(true, ThumbsUp, 'Me sirvió')}
      {boton(false, ThumbsDown, 'No me sirvió')}
      {util !== null && <span className="text-[0.6875rem] text-slate-400 ml-1">{util ? 'Gracias' : 'Gracias, lo vamos a mejorar'}</span>}
    </div>
  );
};

/** Junto al 👍 👎: escuchar de nuevo lo que dijo Lalan y copiarlo */
const OirYCopiar: React.FC<{ texto: string; sonando: boolean; onOir: () => void }> = ({ texto, sonando, onOir }) => {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); }
    catch {
      // Sin permiso de portapapeles (o navegador viejo): se copia a la antigua
      const area = document.createElement('textarea');
      area.value = texto; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select();
      try { document.execCommand('copy'); } catch { /* noop */ }
      area.remove();
    }
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 1800);
  };
  const clase = 'p-1.5 rounded-full cursor-pointer transition-colors';
  const apagado = 'text-slate-300 hover:text-slate-500 dark:text-neutral-600 dark:hover:text-neutral-400';
  return (
    <div className="flex items-center gap-0.5 -mt-1">
      <button type="button" onClick={onOir} aria-pressed={sonando}
        aria-label={sonando ? 'Detener' : 'Escuchar de nuevo'} title={sonando ? 'Detener' : 'Escuchar de nuevo'}
        className={`${clase} ${sonando ? 'text-[var(--primary)] bg-[var(--primary)]/10' : apagado}`}>
        {sonando ? <Square className="w-3 h-3" fill="currentColor" /> : <Volume2 className="w-3.5 h-3.5" />}
      </button>
      <button type="button" onClick={() => void copiar()} aria-label={copiado ? 'Copiado' : 'Copiar mensaje'} title={copiado ? 'Copiado' : 'Copiar mensaje'}
        className={`${clase} ${copiado ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' : apagado}`}>
        {copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
      {copiado && <span className="text-[0.6875rem] text-slate-400 ml-1" role="status">Copiado</span>}
    </div>
  );
};

const TarjetaAccion: React.FC<{ accion: Accion; ocupada: boolean; onResolver: (a: Accion, si: boolean) => void; onVerChat: (id: string) => void; onAbrirPedido: (id: string) => void }> = ({ accion, ocupada, onResolver, onVerChat, onAbrirPedido }) => {
  // Servicios, rendimientos y lo que Lalan recuerda de ella se GUARDAN; lo demás se MANDA a una clienta
  const delSalon = accion.tipo === 'servicio' || accion.tipo === 'rendimiento' || accion.tipo === 'recuerdo';
  // Repetir una compra deja un borrador en Compras: nada sale al proveedor sin ella
  const compra = accion.tipo === 'compra' ? accion.compra ?? null : null;
  const titulo = compra ? 'Repetir una compra'
    : accion.tipo === 'recuerdo' ? '¿Me acuerdo de esto? Solo entre tú y yo'
    : accion.tipo === 'indicacion' ? 'Indicación para Lalan en el chat'
    : accion.tipo === 'servicio' ? 'Servicio del salón'
    : accion.tipo === 'rendimiento' ? 'Lo que rinde un producto'
    : 'Mensaje para la clienta';
  return (
    <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-sm p-3.5 space-y-2.5">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">{titulo}</div>
      <p className="text-[0.875rem] leading-snug text-slate-700 dark:text-neutral-200">{accion.resumen.replace(/^(Indicación para Lalan en el chat de |Mensaje para )/, '')}</p>
      {compra && accion.estado === 'pendiente' && (
        <button type="button" onClick={() => onAbrirPedido(compra.ordenId)} className="text-[0.8125rem] font-semibold text-[var(--primary)] flex items-center gap-1 cursor-pointer">
          <ShoppingCart className="w-4 h-4" /> Ver {compra.numero}
        </button>
      )}
      {accion.estado === 'pendiente' ? (
        <div className="flex items-center gap-2">
          <button type="button" disabled={ocupada} onClick={() => onResolver(accion, true)}
            className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.875rem] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
            {ocupada ? <Loader2 className="w-4 h-4 animate-spin" /> : delSalon || compra ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />} {compra ? 'Sí, déjalo listo' : accion.tipo === 'recuerdo' ? 'Sí, acuérdate' : delSalon ? 'Sí, guárdalo' : 'Sí, mándalo'}
          </button>
          <button type="button" disabled={ocupada} onClick={() => onResolver(accion, false)}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 text-[0.875rem] font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
            <X className="w-4 h-4" /> No
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 text-[0.8125rem]">
          <span className={`font-semibold ${accion.estado === 'hecha' ? 'text-emerald-600' : accion.estado === 'fallida' ? 'text-rose-600' : 'text-slate-400'}`}>
            {accion.estado === 'hecha' ? (compra ? 'En borrador' : delSalon ? 'Guardado' : 'Enviado') : accion.estado === 'fallida' ? `No salió${accion.resultado ? `: ${accion.resultado}` : ''}` : compra ? 'No se preparó' : delSalon ? 'No se guardó' : 'No se mandó'}
          </span>
          {compra?.nuevoId && (
            <button type="button" onClick={() => onAbrirPedido(compra.nuevoId!)} className="font-semibold text-[var(--primary)] flex items-center gap-1 cursor-pointer">
              <ShoppingCart className="w-4 h-4" /> Abrir {compra.nuevoNumero}
            </button>
          )}
          {accion.conversacionId && (
            <button type="button" onClick={() => onVerChat(accion.conversacionId!)} className="font-semibold text-[var(--primary)] flex items-center gap-1 cursor-pointer">
              <MessageSquareText className="w-4 h-4" /> Ver el chat
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** La tarjeta que va bajo la respuesta de Lalan, según lo que dejó */
const Tarjeta: React.FC<{
  accion: Accion; ocupada: boolean; onResolver: (a: Accion, confirmar: boolean) => void; onVerChat: (id: string) => void;
  onLlevame: (g: GuiaTarjeta) => void; onFallo: (e: unknown) => void; onAbrirPedido: (id: string) => void;
  onIr: (destino: { ir: string; aviso?: string | null }) => void;
}> = ({ accion, ocupada, onResolver, onVerChat, onLlevame, onFallo, onAbrirPedido, onIr }) => {
  if (accion.guia) return <TarjetaGuia guia={accion.guia} onLlevame={onLlevame} />;
  if (accion.documento) return <TarjetaDocumento documento={accion.documento} onFallo={onFallo} />;
  if (accion.tutorial) return <TarjetaTutorial tutorial={accion.tutorial} />;
  if (accion.recordatorio) return <TarjetaRecordatorio recordatorio={accion.recordatorio} onFallo={onFallo} onIr={onIr} />;
  if (accion.cancion) return <TarjetaCancion cancion={accion.cancion} onFallo={onFallo} onIr={onIr} />;
  if (accion.tipo === 'guia' || accion.tipo === 'documento' || accion.tipo === 'tutorial' || accion.tipo === 'recordatorio' || accion.tipo === 'cancion') return null;
  return <TarjetaAccion accion={accion} ocupada={ocupada} onResolver={onResolver} onVerChat={onVerChat} onAbrirPedido={onAbrirPedido} />;
};

/**
 * Una canción que Lalan puso: cuál, dónde suena, y con un toque cambiarla
 * por otra de la búsqueda (si no era esa), quitarla de la cola o abrir la
 * música. Lo que se cambia aquí vive solo en la tarjeta: es música, no un
 * registro del salón.
 */
const TarjetaCancion: React.FC<{
  cancion: CancionTarjeta; onFallo: (e: unknown) => void; onIr: (destino: { ir: string; aviso?: string | null }) => void;
}> = ({ cancion, onFallo, onIr }) => {
  const [actual, setActual] = useState(cancion);
  const [estado, setEstado] = useState<string>(() => estadoDeCancion(cancion));
  const [quitada, setQuitada] = useState(false);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [verOtras, setVerOtras] = useState(false);

  const cambiar = async (o: CancionTarjeta['otras'][number]) => {
    setOcupada(o.videoId);
    try {
      const r = await ponerCancion(o.videoId, actual.modo, actual.id, actual.sedeId);
      setActual((a) => ({
        ...a, id: r.id, videoId: r.pista.videoId, titulo: r.pista.title, canal: r.pista.channel, portada: r.pista.thumbnail,
        sonando: r.sonando, posicion: r.posicion, altavoz: r.altavoz,
        // La que se quitó pasa a ser una opción más
        otras: [{ videoId: a.videoId, titulo: a.titulo, canal: a.canal, portada: a.portada }, ...a.otras.filter((x) => x.videoId !== o.videoId)],
      }));
      setEstado(textoDePuesta(r));
      setQuitada(false);
      setVerOtras(false);
    } catch (e) { onFallo(e); } finally { setOcupada(null); }
  };

  const quitar = async () => {
    if (!actual.id) return;
    setOcupada('quitar');
    try { await api.delete(`/lounge/musica/pedidas/${actual.id}`); setQuitada(true); } catch (e) { onFallo(e); } finally { setOcupada(null); }
  };

  // Se puede quitar mientras espera en la cola (la que ya suena se cambia con «Siguiente» en la música)
  const enCola = !!actual.id && !quitada && (actual.modo === 'cola' || !actual.altavoz);

  return (
    <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-sm p-3.5 space-y-2.5">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1.5">
        <Music2 className="w-3.5 h-3.5" /> {actual.modo === 'ahora' ? 'Música · ahora' : 'Música · en la cola'} · {actual.sede}
      </div>
      <div className="flex items-center gap-3">
        <img src={actual.portada} alt="" className={`w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-neutral-800 ${quitada ? 'opacity-50' : ''}`} />
        <div className="min-w-0">
          <p className={`text-[0.9375rem] font-semibold leading-snug text-slate-800 dark:text-neutral-100 line-clamp-2 ${quitada ? 'line-through opacity-60' : ''}`}>{actual.titulo}</p>
          <p className="text-[0.8125rem] text-slate-500 dark:text-neutral-400 truncate">{actual.canal}</p>
          <p className="mt-0.5 text-[0.75rem] font-semibold text-slate-600 dark:text-neutral-300">{quitada ? 'Quitada de la cola' : estado}</p>
        </div>
      </div>
      <div className="flex gap-2">
        {/* Lalan se hace burbuja y la app abre la música */}
        <button type="button" onClick={() => onIr({ ir: 'lounge' })}
          className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.875rem] font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-[var(--primary)]/25 active:scale-[0.98] transition-transform cursor-pointer">
          <Music2 className="w-4 h-4" /> Ver la música
        </button>
        {enCola && (
          <button type="button" onClick={() => void quitar()} disabled={!!ocupada}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 text-[0.875rem] font-semibold cursor-pointer disabled:opacity-50">
            {ocupada === 'quitar' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Quitar'}
          </button>
        )}
      </div>
      {actual.otras.length > 0 && !quitada && (
        <div>
          <button type="button" onClick={() => setVerOtras((v) => !v)} aria-expanded={verOtras}
            className="text-[0.8125rem] font-semibold text-[var(--primary)] cursor-pointer">
            {verOtras ? 'Ocultar las otras' : '¿No era esa? Ver otras'}
          </button>
          {verOtras && (
            <div className="mt-2 space-y-1.5">
              {actual.otras.map((o) => (
                <button key={o.videoId} type="button" onClick={() => void cambiar(o)} disabled={!!ocupada}
                  className="w-full flex items-center gap-2.5 p-1.5 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-60">
                  <img src={o.portada} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-100 dark:bg-neutral-800" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.8125rem] font-semibold text-slate-800 dark:text-neutral-100 line-clamp-1">{o.titulo}</span>
                    <span className="block text-[0.75rem] text-slate-500 dark:text-neutral-400 truncate">{o.canal}</span>
                  </span>
                  <span className="shrink-0 text-[0.75rem] font-bold text-[var(--primary)] px-2">
                    {ocupada === o.videoId ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Esta'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/** Lo que dice la tarjeta de una canción recién puesta, con lo que contó el servidor */
function estadoDeCancion(c: CancionTarjeta): string {
  if (!c.altavoz) return c.modo === 'ahora' ? 'Primera en la cola: sonará al encender la música' : `En la cola, puesto ${c.posicion}: sonará al encender la música`;
  if (c.sonando || (c.modo === 'ahora' && c.posicion === 0)) return `Sonando en ${c.altavoz}`;
  return c.posicion <= 1 ? 'Va después de la que suena' : `En la cola, puesto ${c.posicion}`;
}

/** Un recordatorio que Lalan guardó: cuándo y para quién, y quitarlo si no era */
const TarjetaRecordatorio: React.FC<{
  recordatorio: RecordatorioTarjeta; onFallo: (e: unknown) => void; onIr: (destino: { ir: string; aviso?: string | null }) => void;
}> = ({ recordatorio, onFallo, onIr }) => {
  const [quitado, setQuitado] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const quitar = async () => {
    setQuitando(true);
    try { await pendientesApi.quitar(recordatorio.id); setQuitado(true); avisarCambioPendientes(); } catch (e) { onFallo(e); } finally { setQuitando(false); }
  };
  return (
    <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-sm p-3.5 space-y-2.5">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-[var(--primary)]">{recordatorio.para ? `Encargo para ${recordatorio.para.split(' ')[0]}` : 'Recordatorio'}</div>
      <div>
        <p className={`text-[0.9375rem] font-semibold leading-snug text-slate-800 dark:text-neutral-100 ${quitado ? 'line-through opacity-60' : ''}`}>{recordatorio.texto}</p>
        <p className="mt-0.5 text-[0.8125rem] text-slate-500 dark:text-neutral-400 first-letter:uppercase">{quitado ? 'Quitado' : cuandoConAviso(recordatorio.cuando, recordatorio.aviso)}</p>
      </div>
      {!quitado && (
        <div className="flex gap-2">
          {/* Lalan se hace burbuja y la app abre Recordatorios con este marcado */}
          <button type="button" onClick={() => onIr({ ir: 'recordatorios', aviso: `recordatorio:${recordatorio.id}` })}
            className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.875rem] font-bold flex items-center justify-center gap-1.5 shadow-sm shadow-[var(--primary)]/25 active:scale-[0.98] transition-transform cursor-pointer">
            <BellRing className="w-4 h-4" /> Ver recordatorios
          </button>
          <button type="button" onClick={() => void quitar()} disabled={quitando}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 text-[0.875rem] font-semibold cursor-pointer disabled:opacity-50">
            {quitando ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Quitar'}
          </button>
        </div>
      )}
    </div>
  );
};

/** Un plan que Lalan dejó guardado: se descarga en PDF y queda en Mis planes */
const TarjetaDocumento: React.FC<{ documento: DocumentoTarjeta; onFallo: (e: unknown) => void }> = ({ documento, onFallo }) => {
  const [bajando, setBajando] = useState(false);
  const descargar = async () => {
    setBajando(true);
    try { await descargarPlan(documento.id, documento.titulo); } catch (e) { onFallo(e); } finally { setBajando(false); }
  };
  return (
    <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-sm p-3.5 space-y-2.5">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">Plan guardado</div>
      <div>
        <p className="text-[0.875rem] font-semibold leading-snug text-slate-700 dark:text-neutral-200">{documento.titulo}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[0.75rem] text-slate-500 dark:text-neutral-400">
          {documento.sede && <><MapPin className="w-3 h-3" /> {documento.sede} · </>}En Mis planes
        </p>
      </div>
      <button type="button" onClick={descargar} disabled={bajando}
        className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.875rem] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
        {bajando ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />} Descargar PDF
      </button>
    </div>
  );
};

/** "Ver cómo": las fotos paso a paso de algo que se hace fuera de la app, para este aparato */
const TarjetaTutorial: React.FC<{ tutorial: TutorialTarjeta }> = ({ tutorial }) => {
  const [viendo, setViendo] = useState(false);
  return (
    <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-sm p-3.5 space-y-2.5">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">Paso a paso con fotos</div>
      <p className="text-[0.875rem] font-semibold leading-snug text-slate-700 dark:text-neutral-200">{tutorial.nombre}</p>
      <button type="button" onClick={() => setViendo(true)}
        className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.875rem] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
        <Images className="w-4 h-4" /> Ver cómo
      </button>
      <VerComo tema={viendo ? tutorial.tema : null} onCerrar={() => setViendo(false)} />
    </div>
  );
};

/** La tarjeta "Llévame": la app abre la pantalla de la tarea y señala dónde tocar */
const TarjetaGuia: React.FC<{ guia: GuiaTarjeta; onLlevame: (g: GuiaTarjeta) => void }> = ({ guia, onLlevame }) => {
  const enLaApp = guiaPorId(guia.id);
  return (
    <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-sm p-3.5 space-y-2.5">
      <div className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">Te llevo</div>
      <div>
        <p className="text-[0.875rem] font-semibold leading-snug text-slate-700 dark:text-neutral-200">{guia.nombre}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[0.75rem] text-slate-500 dark:text-neutral-400">
          {guia.sede && <><MapPin className="w-3 h-3" /> {guia.sede} · </>}
          {enLaApp ? `${enLaApp.pasos.length} ${enLaApp.pasos.length === 1 ? 'paso' : 'pasos'}` : 'Actualiza la app para ver esta guía'}
        </p>
      </div>
      {enLaApp && (
        <button type="button" onClick={() => onLlevame(guia)}
          className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.875rem] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
          <Navigation className="w-4 h-4" /> Llévame
        </button>
      )}
    </div>
  );
};

/** El botón flotante (móvil): la esfera chiquita, siempre a mano */
export const BotonLalan: React.FC = () => {
  const { currentUser } = useAuth();
  const puede = puedeHablarConLalan(currentUser?.role);
  // Los ajustes se traen al entrar a la app: al abrir a Lalan ya se sabe qué voz usar
  useEffect(() => { if (puede) void cargarAjustesLalan(); }, [puede]);
  // La esfera del teléfono es la burbuja de PantallaLalan: se mueve desde el primer toque
  return null;
};

const TAM_BURBUJA = 60;
const BORDE_BURBUJA = 12;
/** A cuánto del centro del zafacón (en px) la burbuja "cae" dentro */
const RADIO_ZAFACON = 56;
/** Lo que se mueve el dedo antes de contar como arrastre y no como toque */
const UMBRAL_ARRASTRE = 6;
const CLAVE_POS_BURBUJA = 'lalan_burbuja_pos';
const RESORTE = { type: 'spring', stiffness: 420, damping: 34 } as const;
interface PosBurbuja { lado: 'izq' | 'der'; y: number }

/** Dónde la dejó la persona: el lado y la altura (en proporción de la pantalla) */
function posGuardada(): PosBurbuja {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE_POS_BURBUJA) || 'null') as PosBurbuja | null;
    if (p && (p.lado === 'izq' || p.lado === 'der') && typeof p.y === 'number') return p;
  } catch { /* noop */ }
  return { lado: 'der', y: 0.72 };
}
/** Dónde queda el centro de la burbuja (la misma cuenta que usa la burbuja para ponerse) */
function destinoBurbuja(): Destino {
  const p = posGuardada();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = p.lado === 'der' ? vw - TAM_BURBUJA - BORDE_BURBUJA : BORDE_BURBUJA;
  const y = Math.min(Math.max(p.y * vh, BORDE_BURBUJA + 40), vh - TAM_BURBUJA - BORDE_BURBUJA);
  return { cx: x + TAM_BURBUJA / 2, cy: y + TAM_BURBUJA / 2, tam: TAM_BURBUJA };
}
function guardarPos(p: PosBurbuja) { try { localStorage.setItem(CLAVE_POS_BURBUJA, JSON.stringify(p)); } catch { /* noop */ } }

/**
 * Al soltar un arrastre el navegador manda un "click" a lo que quede debajo
 * del dedo (en el iPhone abría la tarjeta de abajo). Ese click se traga.
 */
function tragarElClick() {
  const tragar = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  window.addEventListener('click', tragar, true);
  window.setTimeout(() => window.removeEventListener('click', tragar, true), 450);
}

const ETIQUETA_BURBUJA: Record<ModoEsfera, string> = {
  reposo: 'Lalan, tu asistente con IA. Toca para preguntarle',
  escuchando: 'Lalan te escucha. Toca para abrir el chat',
  pensando: 'Lalan está pensando. Toca para abrir el chat',
  hablando: 'Lalan está hablando. Toca para abrir el chat',
};

/**
 * La esfera flotante de Lalan. En el teléfono está siempre (también con
 * Lalan cerrada) y se puede mover desde el primer momento; tocarla la abre.
 * Minimizada sigue escuchando y hablando. Se arrastra a cualquier lado y se
 * pega al borde más cercano. Mientras se arrastra aparece el zafacón abajo al
 * centro, flotando sobre el menú: soltarla encima la cierra.
 */
const BurbujaLalan: React.FC<{
  visible: boolean; viva: boolean; modo: ModoEsfera; nivel: number; pulso: number; cierre: number; sinLeer: boolean;
  /** Llega la esfera volando: la burbuja aparece ya del tamaño, sin crecer */
  sinEntrada?: boolean;
  /** Genio: la pantalla entra en la esfera; la esfera se abre un poco al tragársela */
  tragando?: boolean;
  onAbrir: () => void; onCerrar: () => void;
}> = ({ visible, viva, modo, nivel, pulso, cierre, sinLeer, sinEntrada, tragando, onAbrir, onCerrar }) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [arrastrando, setArrastrando] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [tirando, setTirando] = useState(false);
  const ancla = useRef<HTMLDivElement>(null);
  const inicio = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const movio = useRef(false);
  const descubierta = useLalanDescubierta();
  const quieto = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** La pastilla «Pregúntale a Lalan»: sale sola un rato mientras no la haya abierto nunca */
  const [pista, setPista] = useState(false);
  const lado = posGuardada().lado;

  useEffect(() => {
    if (!visible || viva || descubierta) { setPista(false); return; }
    let quitar = 0;
    const poner = window.setTimeout(() => {
      if (!tocaPista()) return;
      setPista(true);
      quitar = window.setTimeout(() => setPista(false), 9000);
    }, 1400);
    return () => { window.clearTimeout(poner); window.clearTimeout(quitar); };
  }, [visible, viva, descubierta]);

  const colocar = useCallback((p: PosBurbuja, suave: boolean) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const nx = p.lado === 'der' ? vw - TAM_BURBUJA - BORDE_BURBUJA : BORDE_BURBUJA;
    const ny = Math.min(Math.max(p.y * vh, BORDE_BURBUJA + 40), vh - TAM_BURBUJA - BORDE_BURBUJA);
    if (suave) { void animate(x, nx, RESORTE); void animate(y, ny, RESORTE); }
    else { x.set(nx); y.set(ny); }
  }, [x, y]);

  useEffect(() => {
    if (!visible) return;
    setTirando(false);
    setSobre(false);
    colocar(posGuardada(), false);
    const alCambiar = () => colocar(posGuardada(), false);
    window.addEventListener('resize', alCambiar);
    return () => window.removeEventListener('resize', alCambiar);
  }, [visible, colocar]);

  /**
   * Dónde queda el centro del zafacón: lo marca un punto quieto (sin
   * animación) en su lugar fijo. Así se pone rojo siempre que la burbuja
   * llega, aunque el zafacón todavía esté entrando.
   */
  const centroZafacon = () => {
    const r = ancla.current?.getBoundingClientRect();
    return r ? { cx: r.left, cy: r.top } : { cx: window.innerWidth / 2, cy: window.innerHeight - 76 };
  };
  const cayendo = () => {
    const z = centroZafacon();
    return Math.hypot(x.get() + TAM_BURBUJA / 2 - z.cx, y.get() + TAM_BURBUJA / 2 - z.cy) < RADIO_ZAFACON;
  };

  /*
   * El arrastre se hace a mano (con el dedo capturado): así se mueve desde el
   * primer toque, sin esperar, y un arrastre nunca cuenta como toque.
   */
  const alBajar = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (tirando) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    inicio.current = { x: x.get(), y: y.get(), px: e.clientX, py: e.clientY };
    movio.current = false;
  };
  const alMover = (e: React.PointerEvent<HTMLButtonElement>) => {
    const i = inicio.current;
    if (!i) return;
    const dx = e.clientX - i.px;
    const dy = e.clientY - i.py;
    if (!movio.current) {
      if (Math.hypot(dx, dy) < UMBRAL_ARRASTRE) return;
      movio.current = true;
      setArrastrando(true);
    }
    x.set(i.x + dx);
    y.set(i.y + dy);
    setSobre(cayendo());
  };
  const alSoltar = () => {
    const i = inicio.current;
    inicio.current = null;
    if (!i || !movio.current) return;
    tragarElClick();
    if (cayendo()) {
      // Entra al zafacón, se encoge y se cierra
      const z = centroZafacon();
      setTirando(true);
      void animate(x, z.cx - TAM_BURBUJA / 2, RESORTE);
      void animate(y, z.cy - TAM_BURBUJA / 2, RESORTE);
      window.setTimeout(() => { setArrastrando(false); setSobre(false); onCerrar(); }, 320);
      return;
    }
    setArrastrando(false);
    setSobre(false);
    const p: PosBurbuja = { lado: x.get() + TAM_BURBUJA / 2 < window.innerWidth / 2 ? 'izq' : 'der', y: y.get() / window.innerHeight };
    guardarPos(p);
    colocar(p, true);
  };

  return (
    <>
      {/* El centro del zafacón: 18 px del borde + el aviso (~20 px) y su espacio (6 px) + medio círculo (32 px) */}
      {visible && (
        <div ref={ancla} aria-hidden="true" className="fixed left-1/2 w-0 h-0 pointer-events-none"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 76px)' }} />
      )}
      <AnimatePresence>
        {visible && (arrastrando || tirando) && (
          <motion.div key="zafacon" aria-hidden="true"
            className="fixed inset-x-0 z-[405] flex justify-center pointer-events-none"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)' }}
            initial={{ opacity: 0, y: 36 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 36 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
            <div className="flex flex-col items-center gap-1.5">
              <motion.div
                animate={{ scale: sobre ? 1.18 : 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}
                className={`w-16 h-16 rounded-full flex items-center justify-center backdrop-blur-xl border shadow-xl transition-colors duration-200 ${sobre
                  ? 'bg-rose-500 border-rose-400 text-white shadow-rose-500/40'
                  : 'bg-white/85 dark:bg-neutral-900/85 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-neutral-300 shadow-black/10'}`}>
                <Trash2 className="w-6 h-6" />
              </motion.div>
              <span className="h-5 flex items-center px-2.5 rounded-full text-[0.6875rem] font-semibold bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md text-slate-600 dark:text-neutral-300 shadow-sm">
                {sobre ? 'Suelta para cerrar a Lalan' : 'Cerrar a Lalan'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {visible && (
          <motion.div key="burbuja" data-lalan-burbuja
            className={`fixed left-0 top-0 ${viva || arrastrando ? 'z-[410]' : 'z-40'}`}
            style={{ x, y, width: TAM_BURBUJA, height: TAM_BURBUJA }}
            initial={sinEntrada ? false : tragando ? { opacity: 0, scale: 0.7 } : { opacity: 0, scale: 0.4 }}
            animate={tragando
              ? { opacity: 1, scale: [0.7, 1, 1.22, 1] }
              : { opacity: tirando ? 0 : 1, scale: tirando ? 0.2 : sobre ? 0.82 : arrastrando ? 1.08 : 1 }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={tragando
              ? { duration: DURACION_MINIMIZAR.genio / 1000 + 0.18, times: [0, 0.3, 0.88, 1], ease: 'easeOut' }
              : { type: 'spring', stiffness: 380, damping: 28 }}>
            {/* Mientras no la conoce, la esfera respira: un halo suave del color de la marca */}
            {!descubierta && !quieto && !arrastrando && !tirando && modo === 'reposo' && [0, 1.2].map((retraso) => (
              <motion.span key={retraso} aria-hidden="true"
                className="absolute inset-0 rounded-full bg-[var(--primary)] pointer-events-none"
                initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 1.7], opacity: [0.35, 0] }}
                transition={{ duration: 2.4, delay: retraso, repeat: Infinity, ease: 'easeOut' }} />
            ))}
            {/* «Pregúntale a Lalan»: dice qué es la esfera, al lado contrario del borde */}
            <AnimatePresence>
              {pista && !arrastrando && !tirando && (
                <motion.button key="pista" type="button" onClick={onAbrir}
                  initial={{ opacity: 0, x: lado === 'der' ? 10 : -10, scale: 0.92 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: lado === 'der' ? 10 : -10, scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                  className={`absolute top-1/2 -translate-y-1/2 ${lado === 'der' ? 'right-[calc(100%+12px)] origin-right' : 'left-[calc(100%+12px)] origin-left'} flex items-center gap-2 pl-2.5 pr-3.5 py-2 rounded-2xl bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-xl shadow-black/10 text-left whitespace-nowrap cursor-pointer`}>
                  <span className="w-7 h-7 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5" />
                  </span>
                  <span>
                    <span className="block text-[0.8125rem] font-bold leading-tight text-slate-900 dark:text-white">Pregúntale a Lalan</span>
                    <span className="block text-[0.6875rem] leading-tight text-slate-500 dark:text-neutral-400">Tu asistente con IA · voz o texto</span>
                  </span>
                  {/* La puntita que señala la esfera */}
                  <span aria-hidden="true" className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-white/95 dark:bg-neutral-900/95 border-slate-200/80 dark:border-white/10 ${lado === 'der' ? '-right-[5px] border-t border-r' : '-left-[5px] border-b border-l'}`} />
                </motion.button>
              )}
            </AnimatePresence>
            <button type="button" aria-label={ETIQUETA_BURBUJA[modo]} data-medir="Abrir Lalan"
              title="Toca para abrir el chat · arrástrala al zafacón para cerrarla"
              onPointerDown={alBajar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alSoltar}
              onClick={() => { if (movio.current) { movio.current = false; return; } onAbrir(); }}
              className="relative w-full h-full rounded-full cursor-pointer touch-none select-none shadow-xl shadow-[var(--primary)]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
              <EsferaLalan modo={modo} nivel={nivel} pulso={pulso} tamano={TAM_BURBUJA} />
              {modo === 'escuchando' && cierre > 0 && (
                <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
                  <circle cx="50" cy="50" r="40" fill="none" stroke="var(--primary)" strokeOpacity="0.9" strokeWidth="3" strokeLinecap="round"
                    strokeDasharray={`${cierre * 251.3} 251.3`} />
                </svg>
              )}
              {/* «Lalan AI»: que se sepa de un vistazo quién es la esfera */}
              <span aria-hidden="true"
                className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-4 px-1.5 flex items-center gap-0.5 whitespace-nowrap rounded-full bg-white dark:bg-neutral-900 text-[var(--primary)] text-[0.5625rem] font-bold shadow-md ring-1 ring-[var(--primary)]/20 pointer-events-none">
                <Sparkles className="w-2 h-2" />Lalan AI
              </span>
              {/* Dijo algo mientras estaba en burbuja (en silencio solo se lee) */}
              <AnimatePresence>
                {sinLeer && (
                  <motion.span key="nuevo" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                    className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[var(--primary)] ring-2 ring-white dark:ring-neutral-900" />
                )}
              </AnimatePresence>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
