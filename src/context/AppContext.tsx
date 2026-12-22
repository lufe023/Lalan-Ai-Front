import { ponerSegundoMusica } from '../services/segunderoMusica';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { guardarDestino } from '../services/enlaceEntrada';
import {
  Appointment, AppointmentStatus, AvisoCita, MetodoAdelanto, BotChannelConfig, ChatMessage,
  Client, CommunicationChannel, Conversation, LoungeTrack, ServiceCategory,
  SalonBusinessSettings, SalonProduct, SalonService, SystemLog, CategoriaCatalogo, TipoCategoria, PapelEnLounge, LineaDeReceta,
} from '../types';
import { INITIAL_SYSTEM_LOGS, INITIAL_SETTINGS } from '../data/mockData';
import { loungeAudio } from '../utils/loungeAudio';
import { api, subirArchivo, urlDeFoto } from '../services/api';
import { alRecibir, alConectar } from '../services/socket';
import { conSedeLocal, sedeLocal } from '../services/sedeLocal';
import { EVENTO_IR } from '../services/avisos';
import { ABRIR_PEDIDO, EVENTO_ABRIR_PEDIDO } from '../services/compras';
import { PeticionCancion, componerCola, indicesDePeticiones } from '../utils/peticiones';
import {
  estadoMusica, soyElAnfitrion, ordenar, cuandoSepamos, useMusicaSala,
} from '../services/musica';
import { encenderMandoSistema } from '../utils/mandoSistema';
import { useAuth } from './AuthContext';
import type { PrecioEnSede } from '../components/catalogo/VariantesDePrecio';

/** Moneda del salón. La base tiene rateToBase = 1 y es en la que vive la caja. */
export interface Currency {
  id: string;
  code: string;
  symbol: string;
  name: string;
  rateToBase: number;
  isBase: boolean;
  active: boolean;
  rateUpdatedAt?: string;
  denominations: { id: string; value: number; kind: string; active: boolean }[];
}

/** Una línea del ticket */
export interface SaleItem {
  id: string;
  kind: 'service' | 'product' | 'courtesy';
  serviceId?: string | null;
  productId?: string | null;
  label: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number | null;
  lineTotal: number;
  notes?: string | null;
  /** Quién hizo el servicio o vendió el producto: su comisión va con la línea */
  staffId?: string | null;
  staffName?: string | null;
}

/** El consumo de la cita: cortesías y ventas en el mismo documento */
export interface Sale {
  id: string;
  status: 'open' | 'paid' | 'void';
  clientId?: string | null;
  clientName?: string | null;
  appointmentId?: string | null;
  currencyCode: string;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidTotal: number;
  tipTotal: number;
  items: SaleItem[];
  payments: { id: string; method: string; amount: number; tip: number; reference?: string | null }[];
  label?: string | null;
  priceListId?: string | null;
  priceList?: { id: string; name: string; isDefault: boolean } | null;
  openedAt: string;
  closedAt?: string | null;
}

/** Un gusto que no puedes satisfacer todavía */
export interface DemandItem {
  pide: string;
  tipo: string;
  clientas: { id: string; nombre: string; cuando: string; intensidad: number | null }[];
  producto: { id: string; name: string; sku: string; stock: number; minStock: number; basePrice: number } | null;
  estado: 'sin_producto' | 'agotado' | 'bajo' | 'ok';
  ingresoEnRiesgo: number;
  proximaCita: string | null;
}

/** Una fila de la bitácora del salón (tabla lounge_events) */
export interface LoungeEvent {
  id: string;
  kind: 'courtesy' | 'sale' | 'track_played' | 'ambience_set';
  label: string;
  clientId?: string | null;
  clientName?: string | null;
  refId?: string | null;
  quantity?: number | null;
  amount?: number | null;
  currencyCode?: string | null;
  metadata?: any;
  createdAt: string;
}


export type ScreenName = 'dashboard' | 'calendar' | 'clients' | 'catalog' | 'chats' | 'bots' | 'settings' | 'lounge' | 'price-lists' | 'ganancias' | 'caja' | 'citas-report' | 'conversiones-report' | 'sala' | 'plataforma' | 'informes' | 'mi-semana' | 'compras' | 'avisos' | 'mi-actividad' | 'recordatorios';

// ═══════════════════════════════════════════════════════════════════
//  SALA Y TURNOS
// ═══════════════════════════════════════════════════════════════════

export interface SalonZone {
  id: string;
  name: string;
  /** Prefijo del código de turno: "G", "B" */
  prefix: string;
  color?: string | null;
  sortOrder: number;
  active: boolean;
  /** Tipos de servicio que se hacen aquí. Vacío = de todo. Es lo que usa la asistente para saber quién atiende qué */
  serviceCategories?: ServiceCategory[];
  /** No es de servicios (bar, recepción): ahí no se agenda y su gente no recibe citas */
  sinServicios?: boolean;
  staff?: { id: string; name: string; role: string; avatar?: string | null }[];
}

export interface SalonStaff {
  id: string;
  name: string;
  /** La especialidad */
  role: string;
  avatar?: string | null;
  /** Su foto (catalogo/fotos/:id), la que sale en la Vitrina y el quiosco */
  fotoId?: string | null;
  phone?: string | null;
  active: boolean;
  /** Cumpleaños "MM-DD" y el año si se sabe: Lalan lo recuerda en «Tu día» */
  cumpleMesDia?: string | null;
  cumpleAnio?: number | null;
  zoneId?: string | null;
  zone?: { id: string; name: string; prefix: string; color?: string | null } | null;
  /** Su horario propio; null = trabaja todo el horario del salón */
  horarioSemanal?: import('../types').DiaDeHorario[] | null;
  /** ¿Se le ponen citas? null = según su especialidad (el bartender no) */
  atiendeCitas?: boolean | null;
  /** Las sedes donde trabaja (la suya primero); vacío = en todas */
  sedes?: string[];
}

export type QueueStatus = 'waiting' | 'called' | 'serving' | 'done' | 'cancelled' | 'no_show';

export interface QueueTicket {
  id: string;
  /** "G15", ya armado */
  code: string;
  prefix: string;
  number: number;
  /** Solo el nombre de pila: lo recorta el backend */
  displayName: string;
  reason?: string | null;
  status: QueueStatus;
  zoneId?: string | null;
  zone?: { id: string; name: string; prefix: string; color?: string | null } | null;
  staffId?: string | null;
  staffName?: string | null;
  staff?: { id: string; name: string; role: string; avatar?: string | null } | null;
  appointmentId?: string | null;
  clientId?: string | null;
  createdAt: string;
  calledAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  notes?: string | null;
}

/** Una cita de hoy que todavía no ha llegado al local */
export interface PorLlegar {
  id: string;
  clientId?: string | null;
  clientName: string;
  serviceName: string;
  staffId?: string | null;
  staffName?: string | null;
  startsAt: string;
  status: string;
}

export interface SalaEnVivo {
  fecha: string;
  zonas: SalonZone[];
  atendiendo: QueueTicket[];
  llamando: QueueTicket[];
  esperando: QueueTicket[];
  terminados: QueueTicket[];
  porLlegar: PorLlegar[];
}

/** Lo que quien recibe necesita saber de la clienta que acaba de llegar */
export interface Bienvenida {
  clienteId: string;
  nombre: string;
  avatar?: string | null;
  primeraVez: boolean;
  visitas: number;
  servicio: string | null;
  especialista: string | null;
  bebidas: string[];
  musica: string[];
  comida: string[];
  alergias: string | null;
  notas: string | null;
  paraServir: { productoId: string; nombre: string; precio: number; cortesia: boolean }[];
}

/**
 * Algo que necesita a una persona: un chat que la asistente pasó a alguien
 * del salón, o una cita que agendó sin especialista. `conversacionId` es la
 * clave de ambos (en una cita, el id de la cita).
 */
export interface AvisoAtencion {
  tipo: 'chat' | 'cita';
  conversacionId: string;
  cliente: string;
  canal: CommunicationChannel;
  motivo: string;
  en: string;
}

/** Una pregunta a quien usa la app, con sus respuestas posibles (ver `preguntar`) */
export interface Consulta {
  titulo: string;
  mensaje: string;
  opciones: { id: string; texto: string; principal?: boolean }[];
}

export interface ToastInfo {
  id: string; title: string; message: string;
  type?: 'success' | 'info' | 'warning'; icon?: string;
}

// ── Price Lists ────────────────────────────────────────────────────────────────
export type PriceRuleTarget =
  | 'service'
  | 'product'
  | 'category'
  | 'service_category'
  | 'product_category'
  | 'specific_service'
  | 'specific_product'
  | 'all_services';

export interface PriceListRule {
  id: string;
  target: PriceRuleTarget;
  contextKey?: string;        // serviceId | productId | categorySlug
  modifierType?: 'percent' | 'fixed';
  modifierValue?: number;     // negative = discount, positive = surcharge
  serviceCategoryKey?: string;
  productCategoryKey?: string;
  serviceId?: string;
  productId?: string;
  fixedPrice?: number;
  priceMultiplier?: number;
  discountPercent?: number;
  /** Usa la variante con este nombre de cada servicio ("VIP") */
  varianteNombre?: string;
}
export interface PriceList {
  id: string;
  name: string;
  description?: string;
  isDefault: boolean;
  rules: PriceListRule[];
  clientCount: number;
  startDate?: string;
  endDate?: string;
  active?: boolean;
  /** Se aplica sola a las clientas con esta etiqueta (vip, frecuente…) */
  etiqueta?: string | null;
  /** La asistente le dice a la clienta su precio de esta lista y agenda con él */
  aiInforma?: boolean;
}
// ──────────────────────────────────────────────────────────────────────────────

interface AppContextType {
  currentScreen: ScreenName;
  navigateTo: (screen: ScreenName) => void;
  navigateToCatalog: (opts: { serviceId?: string; productId?: string; tab?: 'config' | 'recipe' }) => void;
  screenHistory: ScreenName[];
  goBack: () => void;
  catalogDeepLink: { serviceId?: string; productId?: string; tab?: 'config' | 'recipe' } | null;
  clearCatalogDeepLink: () => void;
  /** Todo lo que se ha cargado hasta ahora, no "todas las del salón". */
  clients: Client[];
  isLoadingClients: boolean;
  /** ¿Queda directorio por detrás de lo que ya se trajo? */
  clientsHasMore: boolean;
  /** Cuántas hay en total en el salón (no cuántas se han cargado) */
  clientsTotal: number | null;
  /** Trae la siguiente página y la SUMA al caché */
  cargarMasClientas: () => Promise<void>;
  /** Busca en el servidor y suma los resultados al caché, sin quitar nada */
  buscarClientas: (texto: string) => Promise<void>;
  addClient: (client: Omit<Client, 'id' | 'registeredDate'>) => Promise<Client>;
  updateClient: (id: string, updated: Partial<Client>) => Promise<void>;
  /** Archiva (no borra): sus citas, ventas y chats se quedan */
  deleteClient: (id: string) => Promise<void>;
  /** Saca del archivo a una clienta y la devuelve al directorio */
  restaurarClienta: (id: string) => Promise<Client>;
  services: SalonService[];
  addService: (service: Omit<SalonService, 'id'>) => Promise<SalonService>;
  updateService: (id: string, updated: Partial<SalonService>) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  toggleServiceAi: (id: string, aiAvailable: boolean) => Promise<void>;
  /** "Copiar a otra sede": con su precio, variantes, duración y receta */
  copiarServicio: (id: string, sedes: string[]) => Promise<void>;
  /** Quiénes hacen el servicio ([] = los de la zona de su categoría) */
  ponerEspecialistasServicio: (id: string, especialistaIds: string[]) => Promise<void>;
  /** Los servicios que hace una especialista (los que no estén se le quitan) */
  guardarServiciosDeEspecialista: (staffId: string, servicioIds: string[]) => Promise<void>;
  /** Pone o quita la foto. Dentro de una sede, un servicio de la cadena se separa en su copia: devuelve el que quedó */
  ponerFotoServicio: (id: string, dataUrl: string) => Promise<SalonService>;
  quitarFotoServicio: (id: string) => Promise<SalonService>;
  /** El carrusel (hasta 10 fotos): agrega una, quita una o las ordena. La primera es la portada */
  galeriaServicio: (id: string, cambio: CambioDeGaleria) => Promise<SalonService>;
  /** Desde "Todas las sedes": el precio de un servicio en cada sede (null = el del salón, [] = no se ofrece) */
  preciosServicioEnSedes: (id: string, sedes: PrecioEnSede[]) => Promise<void>;
  /** Desde "Todas las sedes": el precio de un producto en cada sede (null = el del salón) */
  preciosProductoEnSedes: (id: string, sedes: PrecioEnSede[]) => Promise<void>;
  products: SalonProduct[];
  addProduct: (product: Omit<SalonProduct, 'id'>, sedeDelStock?: string) => Promise<SalonProduct>;
  /** Guarda la receta completa de un preparado (reemplaza la anterior) */
  guardarRecetaProducto: (productId: string, receta: LineaDeReceta[]) => Promise<SalonProduct>;

  // ── Categorías del salón (las crea cada salón; las iniciales vienen solas) ──
  categorias: CategoriaCatalogo[];
  cargarCategorias: () => Promise<void>;
  /** Vuelve a pedir servicios y productos (tras pasar el catálogo a otra moneda, por ejemplo) */
  recargarCatalogo: () => Promise<void>;
  /** Las activas de un tipo, en su orden */
  categoriasDe: (kind: TipoCategoria) => CategoriaCatalogo[];
  /** La categoría de una clave (activa o no), para enseñar su nombre e ícono */
  categoriaPorClave: (kind: TipoCategoria, key: string) => CategoriaCatalogo | undefined;
  crearCategoria: (dto: { kind: TipoCategoria; name: string; icon?: string | null; loungeRole?: PapelEnLounge }) => Promise<CategoriaCatalogo>;
  editarCategoria: (id: string, dto: Partial<Pick<CategoriaCatalogo, 'name' | 'icon' | 'loungeRole' | 'active' | 'sortOrder'>>) => Promise<CategoriaCatalogo>;
  /** Borra si está vacía; si tiene cosas dentro la desactiva. Devuelve el motivo si no se pudo borrar. */
  quitarCategoria: (id: string) => Promise<string | null>;
  updateProduct: (id: string, updated: Partial<SalonProduct>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  /** La sede activa vuelve a cobrar el precio del salón */
  usarPrecioDelSalon: (id: string) => Promise<SalonProduct>;
  toggleProductAi: (id: string, aiAvailable: boolean) => Promise<void>;
  ponerFotoProducto: (id: string, dataUrl: string) => Promise<SalonProduct>;
  quitarFotoProducto: (id: string) => Promise<SalonProduct>;
  galeriaProducto: (id: string, cambio: CambioDeGaleria) => Promise<SalonProduct>;
  appointments: Appointment[];
  addAppointment: (appointment: Omit<Appointment, 'id' | 'createdAt'>) => Promise<void>;
  /** Devuelve la comanda que se abrió al atender/completar y su saldo. `cancelado`: la persona se echó atrás */
  updateAppointmentStatus: (
    id: string, status: AppointmentStatus, completedAt?: string,
  ) => Promise<{ saleId: string | null; saldoPendiente: number | null; cancelado?: boolean }>;
  /**
   * Confirma una cita que llegó pendiente. Con `staffId`, antes se la asigna
   * a esa especialista (`forzar`: aunque tenga otra cita a esa hora).
   */
  /** Con `avisar`, el servidor le escribe a la clienta desde el número de Lalan y dice cómo le llegó */
  confirmarCita: (id: string, staffId?: string | null, forzar?: boolean, avisar?: boolean) => Promise<{ cita: Appointment; aviso: AvisoCita | null }>;
  /** Registrar el adelanto que llegó (lo vio en su banco). Si estaba por confirmar, queda confirmada */
  registrarAdelanto: (id: string, datos: { monto: number; metodo: MetodoAdelanto; referencia?: string; avisar?: boolean }) => Promise<{ cita: Appointment; aviso: AvisoCita | null }>;
  /** Mandó un comprobante pero el dinero no está: vuelve a quedar apartada y se le pregunta */
  adelantoNoLlego: (id: string) => Promise<void>;
  /** Pregunta en pantalla y espera la respuesta: el id de la opción, o null si la cierran */
  preguntar: (c: Consulta) => Promise<string | null>;
  consulta: (Consulta & { responder: (id: string | null) => void }) | null;
  deleteAppointment: (id: string) => Promise<void>;
  /** Mover una cita a otro día, hora o especialista (la vista calendario, al arrastrarla) */
  moverCita: (id: string, destino: { fecha: string; hora: string; staffId?: string; staffName?: string; fueraDeHorario?: boolean }) => Promise<Appointment>;
  conversations: Conversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  /** Da un chat por leído (abrirlo en una ventana, por ejemplo) */
  marcarLeida: (id: string) => void;
  /** Conversaciones que pidieron a una persona, llegadas en vivo */
  avisosAtencion: AvisoAtencion[];
  abrirConversacion: (id: string) => void;
  descartarAviso: (id: string) => void;
  toggleChatAiStatus: (conversationId: string, enableAi: boolean) => Promise<void>;
  sendMessageToConversation: (conversationId: string, text: string, sender?: 'client' | 'agent' | 'bot') => Promise<void>;
  /** Vuelve a pedir los chats (por ejemplo, después de mandar una nota de voz) */
  recargarConversaciones: () => Promise<unknown>;
  /** Pide los mensajes más viejos de un chat (la bandeja trae solo los últimos) */
  cargarAnteriores: (id: string) => Promise<void>;
  startChatWithClient: (client: Client) => void;
  botConfigs: BotChannelConfig[];
  /** Vuelve a pedir los canales (tras conectar o desconectar una cuenta de Meta) */
  recargarBots: () => Promise<void>;
  toggleBotChannel: (channelId: CommunicationChannel, enabled: boolean) => Promise<void>;
  /** Con varias sedes: de qué sede se ven los canales ('' = la principal) */
  sedeBots: string;
  elegirSedeBots: (sede: string) => Promise<void>;
  /** La cuenta del canal atiende todas las sedes (un número o un Instagram para la cadena) */
  ponerTodasLasSedes: (channelId: CommunicationChannel, todasLasSedes: boolean) => Promise<void>;
  ponerListas: (channelId: CommunicationChannel, usarListas: boolean) => Promise<void>;
  updateBotMessage: (channelId: CommunicationChannel, field: 'welcomeMessage' | 'offHoursMessage' | 'channelIdentifier', text: string) => Promise<void>;
  settings: SalonBusinessSettings;
  /** Guarda en la sede activa. Devuelve lo que quedó guardado, o null si falló (ya avisó) */
  updateSettings: (newSettings: Partial<SalonBusinessSettings>) => Promise<any | null>;
  metricsPeriod: 'day' | 'week' | 'month';
  setMetricsPeriod: (p: 'day' | 'week' | 'month') => void;
  systemLogs: SystemLog[];
  addSystemLog: (log: Omit<SystemLog, 'id' | 'timestamp'>) => void;
  toast: ToastInfo | null;
  showToast: (title: string, message: string, type?: 'success' | 'info' | 'warning') => void;
  dismissToast: () => void;
  showSplash: boolean;
  triggerSplash: () => void;
  closeSplash: () => void;
  isPhoneFrame: boolean;
  setIsPhoneFrame: (val: boolean) => void;
  loungeTracks: LoungeTrack[];
  currentTrackIndex: number;
  currentTrack: LoungeTrack;
  isPlayingLounge: boolean;
  activeLoungeClient: Client | null;
  /** Todas las clientas del salón; la primera es la del sillón */
  loungeClients: Client[];
  /** La clienta que acaba de llegar, para darle la bienvenida con lo suyo */
  bienvenida: Bienvenida | null;
  cerrarBienvenida: () => void;
  setLoungeClients: (list: Client[]) => void;
  toggleLoungeClient: (c: Client) => void;
  /** Consumo de la cita en curso — cortesías y ventas en el mismo ticket */
  activeSale: Sale | null;
  saleBusy: boolean;
  openSale: (opts?: { clientId?: string | null; appointmentId?: string | null }) => Promise<Sale | null>;
  addSaleItem: (dto: {
    kind: 'service' | 'product' | 'courtesy';
    productId?: string; serviceId?: string; label?: string;
    quantity?: number; unitPrice?: number;
  }) => Promise<void>;
  removeSaleItem: (itemId: string) => Promise<void>;
  setSaleItemQty: (itemId: string, quantity: number) => Promise<void>;
  toggleSaleItemCourtesy: (itemId: string) => Promise<void>;
  /** Cambia quién hizo una línea (su comisión va con ella) */
  setSaleItemStaff: (itemId: string, staffId: string | null) => Promise<void>;
  setSalePriceList: (priceListId: string | null) => Promise<void>;
  // Monedas y billetes
  currencies: Currency[];
  baseCurrency: Currency | null;
  loadCurrencies: () => Promise<void>;
  saveCurrency: (dto: Partial<Currency> & { id?: string }) => Promise<void>;
  deleteCurrency: (id: string) => Promise<void>;
  addDenomination: (currencyId: string, value: number, kind?: string) => Promise<void>;
  removeDenomination: (denomId: string) => Promise<void>;
  /** Todas las comandas abiertas del salón, para saltar entre cuentas */
  openFolios: Sale[];
  loadOpenFolios: () => Promise<void>;
  /** Abre (o recupera) la comanda de una cita concreta, con o sin ficha */
  abrirComandaDeCita: (apt: { id: string; clientId?: string | null; clientName?: string }) => Promise<Sale | null>;
  /** Le pone dueña a una cuenta de mostrador (null la devuelve a mostrador) */
  asignarClientaAFolio: (saleId: string, clientId: string | null) => Promise<boolean>;

  // ── Sala y turnos ──
  sala: SalaEnVivo | null;
  salaCargando: boolean;
  loadSala: () => Promise<void>;
  zonas: SalonZone[];
  /** true si llegaron; false si el servidor falló (las zonas se quedan vacías) */
  loadZonas: () => Promise<boolean>;
  guardarZona: (dto: { id?: string; name: string; prefix: string; color?: string | null; sortOrder?: number; active?: boolean; serviceCategories?: ServiceCategory[]; sinServicios?: boolean }) => Promise<boolean>;
  eliminarZona: (id: string) => Promise<void>;
  especialistas: SalonStaff[];
  loadEspecialistas: () => Promise<void>;
  guardarEspecialista: (dto: { id?: string; name: string; role?: string; zoneId?: string | null; active?: boolean; horarioSemanal?: import('../types').DiaDeHorario[] | null; atiendeCitas?: boolean | null; sedes?: string[]; cumpleanos?: string }) => Promise<boolean>;
  eliminarEspecialista: (id: string) => Promise<void>;
  /** Da el turno: la persona llegó. Con appointmentId es una cita; sin él, walk-in */
  darTurno: (dto: { appointmentId?: string | null; clientId?: string | null; clientName?: string; zoneId?: string | null; staffId?: string | null; reason?: string | null }) => Promise<QueueTicket | null>;
  accionTurno: (id: string, accion: 'call' | 'serve' | 'finish' | 'cancel' | 'no-show', body?: any) => Promise<void>;
  /** Reasigna zona, especialista o servicio sin cambiarle el número */
  moverTurno: (id: string, dto: { zoneId?: string | null; staffId?: string | null; reason?: string | null }) => Promise<void>;
  /** Cierra una comanda: la anula si está vacía, si no solo la saca de la vista */
  cerrarFolio: (saleId: string) => Promise<void>;
  selectFolio: (saleId: string) => Promise<void>;
  newCounterFolio: (label?: string) => Promise<Sale | null>;
  moveSaleItem: (itemId: string, toSaleId: string) => Promise<void>;
  paySale: (dto: { method: string; amount: number; tip?: number; reference?: string; currency?: string }) => Promise<void>;
  closeSale: (permitirSinPagar?: boolean) => Promise<boolean>;
  /**
   * Fiao: cierra la comanda con saldo a nombre de la clienta, o la deja
   * esperando a que la dueña lo autorice. Devuelve en qué quedó.
   */
  dejarFiao: (dto: { fechaPromesa?: string | null; nota?: string | null }) => Promise<{ estado: 'fiado' | 'esperando'; solicitud?: any } | null>;
  /** Vuelve a leer la comanda activa; si otro la cerró (la dueña aprobó el fiao), la suelta */
  refrescarComanda: () => Promise<void>;
  /** Bitácora del salón: cortesías, ventas y canciones. Vive en el backend. */
  loungeEvents: LoungeEvent[];
  loungeEventsLoading: boolean;
  loungeEventsHasMore: boolean;
  loadLoungeEvents: (opts?: { clientId?: string; range?: 'today' | 'all'; append?: boolean }) => Promise<void>;
  recordLoungeEvent: (dto: Partial<LoungeEvent> & { kind: LoungeEvent['kind']; label: string }) => Promise<void>;
  playTrack: (indexOrId?: number | string) => void;
  togglePlayLounge: () => void;
  nextLoungeTrack: () => void;
  prevLoungeTrack: () => void;
  addTrackToLounge: (track: Omit<LoungeTrack, 'id'>) => Promise<void>;
  removeLoungeTrack: (id: string) => Promise<void>;
  setActiveLoungeClient: (client: Client | null) => void;
  serveHospitalityItem: (item: string, extra?: { refId?: string; amount?: number }) => void;
  playMusicForClient: (client: Client) => void;
  // Price Lists
  priceLists: PriceList[];
  isLoadingPriceLists: boolean;
  loadPriceLists: () => Promise<void>;
  createPriceList: (dto: { name: string; description?: string; isDefault?: boolean; rules: Omit<PriceListRule, 'id'>[]; etiqueta?: string | null; aiInforma?: boolean; startDate?: string; endDate?: string }) => Promise<PriceList>;
  updatePriceList: (id: string, dto: { name?: string; description?: string; isDefault?: boolean; rules?: Omit<PriceListRule, 'id'>[]; etiqueta?: string | null; aiInforma?: boolean; startDate?: string; endDate?: string }) => Promise<void>;
  deletePriceList: (id: string) => Promise<void>;
  assignPriceList: (priceListId: string, clientId: string) => Promise<void>;
  unassignPriceList: (clientId: string) => Promise<void>;
  // Ingredients
  loadIngredients: (serviceId: string) => Promise<ServiceIngredient[]>;
  saveIngredients: (serviceId: string, ingredients: Omit<ServiceIngredient, 'id' | 'product'>[]) => Promise<ServiceIngredient[]>;
  // ── YouTube global player (sobrevive al cambio de pantalla) ──
  youtubeEmbed: string | null;
  setYoutubeEmbed: (url: string | null) => void;
  /** Dónde se acopla el video. Gana 'lounge' (la vista grande) sobre 'dock'
   *  (el mini reproductor de la barra). Si no hay ninguno, flota. */
  youtubeAnchorEl: HTMLElement | null;
  /** Cuál zona tiene el video ahora mismo (para que la otra dibuje la miniatura
   *  en vez de un hueco negro vacío) */
  ytAnchorKey: 'lounge' | 'dock' | null;
  setYtLoungeAnchor: (el: HTMLElement | null) => void;
  setYtDockAnchor: (el: HTMLElement | null) => void;
  ytFullscreen: () => void;
  /** En el Reproductor: mostrar el video o la portada del disco */
  ytShowVideo: boolean;
  setYtShowVideo: (v: boolean) => void;
  /** Bloques por clienta y cómo repartirlos entre ellas */
  ytBlocks: YtClientBlock[];
  setYtBlocks: (b: YtClientBlock[]) => void;
  ytMixMode: YtMixMode;
  setYtMixMode: (m: YtMixMode) => void;
  // ── Canciones pedidas por las clientas desde el QR ──
  /** Pendientes, más las que sonaron hace poco */
  peticiones: PeticionCancion[];
  loadPeticiones: () => Promise<void>;
  /** Quitar una petición que aún no ha sonado */
  quitarPeticion: (id: string) => Promise<void>;
  // ── Listas de reproducción ──
  playlists: Playlist[];
  selectedPlaylistIds: string[];
  loadPlaylists: () => Promise<void>;
  togglePlaylistSelected: (id: string) => void;
  createPlaylist: (name: string, clientId?: string | null) => Promise<Playlist | null>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: YtTrack) => Promise<any>;
  addTracksToPlaylist: (playlistId: string, tracks: YtTrack[]) => Promise<any>;
  updatePlaylist: (playlistId: string, dto: { name?: string; pinned?: boolean }) => Promise<any>;
  reorderPlaylistTracks: (playlistId: string, videoIds: string[]) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, videoId: string) => Promise<void>;
  // Cola controlable vía IFrame Player API
  ytPlayerRef: React.MutableRefObject<any>;
  ytQueue: YtTrack[];
  /** Orden de reproducción: posiciones dentro de ytQueue. Al activar aleatorio
   *  se baraja una vez y la lista se redibuja en ese orden, así el salón ve
   *  qué canción viene después. */
  ytOrder: number[];
  ytIndex: number;
  ytPlaying: boolean;
  ytShuffle: boolean;
  ytRepeatMode: 'off' | 'all' | 'one';
  ytMuted: boolean;
  ytVolume: number;
  /** El segundero NO está aquí: ver services/segunderoMusica (repintaría toda la app) */
  ytDuration: number;
  ytReady: boolean;
  setYtQueue: (tracks: YtTrack[], opts?: { keepCurrent?: boolean }) => void;
  setYtPlaying: (v: boolean) => void;
  setYtReady: (v: boolean) => void;
  setYtTime: (v: number) => void;
  setYtDuration: (v: number) => void;
  ytPlayIndex: (i: number) => void;
  ytToggle: () => void;
  ytNext: () => void;
  ytPrev: () => void;
  /** La llama el player cuando una canción termina sola (respeta "repetir una") */
  ytOnEnded: () => void;
  /** Un vídeo falló de verdad al sonar (no solo al buscarlo): se saca del
   *  pozo cacheado de la clienta para que no vuelva a salir en la cola. */
  reportBrokenTrack: (track: YtTrack) => void;
  /** Los vídeos que YouTube ya rechazó en este aparato. Se marcan en la
   *  lista para que nadie los toque esperando que suenen. */
  ytRotos: string[];
  marcarPistaRota: (videoId: string) => void;
  ytSeek: (sec: number) => void;
  ytSetVolume: (v: number) => void;
  ytToggleMute: () => void;
  toggleYtShuffle: () => void;
  cycleYtRepeat: () => void;
}

/** Pista de YouTube resuelta por el backend */
export interface YtTrack {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string | null;
  durationSeconds: number | null;
  /** De quién es este gusto (en colas compartidas) */
  clientId?: string;
  clientName?: string;
  /** Si la pidió una clienta desde el QR: id de la petición y nombre con que la dedicó */
  peticionId?: string;
  pidio?: string | null;
}

/** Bloque de canciones de una fuente (clienta o lista), tal como llega del backend */
export interface YtClientBlock {
  kind?: 'client' | 'playlist';
  clientId: string;
  clientName: string;
  tracks: YtTrack[];
  preferences: string[];
  pinnedCount?: number;
  reason?: string;
}

/** Lista de reproducción guardada */
export interface Playlist {
  id: string;
  name: string;
  clientId: string | null;
  icon: string | null;
  color: string | null;
  pinned: boolean;
  tracks: {
    id: string; videoId: string; title: string;
    channel: string | null; thumbnail: string | null;
    durationSeconds: number | null; position: number;
  }[];
  client?: { id: string; name: string } | null;
}

/** Cómo se reparte la música cuando hay varias clientas en el salón */
export type YtMixMode = 'fair' | 'chair' | 'random';

/**
 * Mezcla los bloques por clienta en una sola cola.
 *
 * - fair   → ronda uno-a-uno: A1, B1, C1, A2, B2, C2…
 * - chair  → igual pero la primera clienta (la del sillón) va doble: A,A,B,C,A,A,B,C…
 * - random → todo en una bolsa y se baraja
 *
 * Vive aquí y no en el backend a propósito: cambiar de modo debe reordenar al
 * instante, sin otra llamada de red ni gastar cuota de YouTube.
 */
export function mixClientQueues(blocks: YtClientBlock[], mode: YtMixMode): YtTrack[] {
  const lanes = blocks
    .filter(b => b.tracks.length)
    .map(b => b.tracks.map(t => ({ ...t, clientId: b.clientId, clientName: b.clientName })));

  if (!lanes.length) return [];
  if (lanes.length === 1) return [...lanes[0]];

  if (mode === 'random') {
    const bag = lanes.flat();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    return bag;
  }

  // Cuántas van seguidas de cada quien en cada vuelta
  const weight = (laneIndex: number) => (mode === 'chair' && laneIndex === 0 ? 2 : 1);

  const cursor = new Array(lanes.length).fill(0);
  const out: YtTrack[] = [];
  const total = lanes.reduce((n, l) => n + l.length, 0);

  while (out.length < total) {
    let movedThisRound = false;
    for (let i = 0; i < lanes.length; i++) {
      for (let k = 0; k < weight(i); k++) {
        if (cursor[i] < lanes[i].length) {
          out.push(lanes[i][cursor[i]++]);
          movedThisRound = true;
        }
      }
    }
    // Salvaguarda: si nadie avanzó, no hay más que repartir
    if (!movedThisRound) break;
  }
  return out;
}

export interface ServiceIngredient {
  id: string;
  productId: string;
  quantity: number;
  unit: string;
  notes?: string;
  product?: { id: string; name: string; category: string; categoryName: string; sku: string; stock: number };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

/**
 * Sumar clientas al caché sin perder las que ya estaban.
 *
 * El directorio local es un montón que solo crece: lo que se trajo al
 * arrancar, lo que se fue cargando al bajar por la lista y lo que apareció
 * al buscar. Buscar NO reemplaza la lista — si tienes quince cargadas y
 * buscas a alguien que no está entre ellas, acabas con dieciséis.
 *
 * Se reordena igual que el servidor (las más recientes arriba) para que al
 * borrar el texto del buscador la lista no quede en un orden caprichoso.
 * El id desempata porque es un uuidv7: lleva la hora dentro, así que
 * ordenar por id es ordenar por antigüedad.
 */
/**
 * Cuántas clientas por tanda.
 *
 * Está aquí suelto y no escrito dentro de cada petición para poder bajarlo
 * a 2 o 3 un rato y ver el scroll infinito funcionando sin necesidad de
 * tener cientos de clientas en la base. Para el uso normal, 20.
 */
const CLIENTAS_POR_PAGINA = 20;

function fundirClientas(previas: Client[], nuevas: Client[]): Client[] {
  const porId = new Map(previas.map(c => [c.id, c]));
  for (const c of nuevas) porId.set(c.id, c);   // la versión del servidor manda
  return [...porId.values()].sort((a, b) => {
    if (a.registeredDate !== b.registeredDate) return a.registeredDate < b.registeredDate ? 1 : -1;
    return a.id < b.id ? 1 : -1;
  });
}

export function mapApiClient(c: any): Client {
  return {
    id: c.id, name: c.name, phone: c.phone ?? '', email: c.email,
    avatar: urlDeFoto(c.avatar) ?? `https://ui-avatars.com/api/?name=${encodeURIComponent(c.name)}&background=e2e8f0&color=475569`,
    preferredChannel: c.preferredChannel ?? 'whatsapp',
    tags: c.tags ?? [], beautyNotes: c.beautyNotes,
    medicalOrAllergyNotes: c.medicalOrAllergyNotes, hospitality: c.hospitalityPrefs,
    totalVisits: c.totalVisits ?? 0, totalSpent: Number(c.totalSpent ?? 0),
    lastVisitDate: c.lastVisitDate ? String(c.lastVisitDate).slice(0, 10) : undefined,
    registeredDate: c.registeredAt ? String(c.registeredAt).slice(0, 10) : new Date().toISOString().slice(0, 10),
    priceListId: c.priceListId,
    trato: c.trato ?? null,
    tratoPersonal: c.tratoPersonal ?? null,
    cumpleanos: c.cumpleMesDia ? (c.cumpleAnio ? `${c.cumpleAnio}-${c.cumpleMesDia}` : c.cumpleMesDia) : null,
    direcciones: Array.isArray(c.direcciones) ? c.direcciones : [],
    sedes: Array.isArray(c.sedes) ? c.sedes : [],
    archivadaEn: c.archivadaEn ?? null,
    ...(c.restaurada ? { restaurada: true } : {}),
  };
}
function mapApiService(s: any): SalonService {
  return {
    id: s.id, name: s.name, category: s.category, categoryName: s.categoryName,
    price: Number(s.basePrice), currencyCode: s.currencyCode, durationMinutes: s.durationMinutes,
    icon: s.icon ?? 'sparkles', color: s.color ?? '#6366f1',
    popular: s.popular ?? false, description: s.description, lalanDice: s.lalanDice ?? '',
    enVitrina: s.enVitrina ?? true,
    vitrinaPrecio: s.vitrinaPrecio ?? 'exacto',
    aiAvailable: s.aiAvailable ?? true, priceTiers: ((s.priceTiers as any[]) ?? []).filter((t: any) => t && typeof t === 'object' && !Array.isArray(t)),
    aiPrecio: s.aiPrecio ?? 'exacto',
    locationId: s.locationId ?? null,
    ocultoEn: Array.isArray(s.ocultoEn) ? s.ocultoEn : [],
    fotoId: s.fotoId ?? null,
    masFotos: Array.isArray(s.masFotos) ? s.masFotos : [],
    especialistaIds: Array.isArray(s.especialistaIds) ? s.especialistaIds : [],
  };
}
/** Un cambio en el carrusel de fotos de un servicio o producto */
export type CambioDeGaleria = { agregar: string } | { video: File } | { quitar: string } | { orden: string[] };

function cambiarGaleria(que: 'services' | 'products', id: string, cambio: CambioDeGaleria) {
  if ('agregar' in cambio) return api.post<any>(`/${que}/${id}/fotos`, { imagen: cambio.agregar });
  if ('video' in cambio) {
    const formulario = new FormData();
    formulario.append('archivo', cambio.video, cambio.video.name);
    return subirArchivo<any>(`/${que}/${id}/videos`, formulario);
  }
  if ('quitar' in cambio) return api.delete<any>(`/${que}/${id}/fotos/${cambio.quitar}`);
  return api.put<any>(`/${que}/${id}/fotos/orden`, { ids: cambio.orden });
}

function mapApiProduct(p: any): SalonProduct {
  return {
    id: p.id, name: p.name, category: p.category, categoryName: p.categoryName,
    sku: p.sku, basePrice: Number(p.basePrice), currencyCode: p.currencyCode, stock: Number(p.stock ?? 0), unit: p.unit ?? 'unit',
    stockPorSede: Array.isArray(p.stockPorSede) ? p.stockPorSede.map((x: any) => ({ locationId: x.locationId, nombre: x.nombre, stock: Number(x.stock ?? 0) })) : undefined,
    stockSinSede: Number(p.stockSinSede ?? 0),
    precioPropio: !!p.precioPropio,
    precioSalon: p.precioSalon ? { basePrice: Number(p.precioSalon.basePrice), currencyCode: p.precioSalon.currencyCode } : undefined,
    preciosPorSede: Array.isArray(p.preciosPorSede) ? p.preciosPorSede.map((x: any) => ({ locationId: x.locationId, nombre: x.nombre, basePrice: Number(x.basePrice), currencyCode: x.currencyCode, priceTiers: Array.isArray(x.priceTiers) ? x.priceTiers : [] })) : undefined,
    unitQty: p.unitQty != null ? Number(p.unitQty) : undefined, unitQtyUnit: p.unitQtyUnit ?? undefined,
      costPrice: p.costPrice != null ? Number(p.costPrice) : undefined,
      minStock: p.minStock != null ? Number(p.minStock) : undefined,
      alertThreshold: p.alertThreshold != null ? Number(p.alertThreshold) : undefined,
      hasLotTracking: p.hasLotTracking ?? false,
      lotStrategy: (p.lotStrategy as 'FEFO' | 'FIFO') ?? 'FEFO',
    fotoId: p.fotoId ?? null, masFotos: Array.isArray(p.masFotos) ? p.masFotos : [], description: p.description ?? '', lalanDice: p.lalanDice ?? '',
    enVitrina: p.enVitrina ?? true,
    vitrinaPrecio: p.vitrinaPrecio ?? 'exacto',
    aiAvailable: p.aiAvailable ?? true, priceTiers: ((p.priceTiers as any[]) ?? []).filter((t: any) => t && typeof t === 'object' && !Array.isArray(t)),
    preparedToOrder: !!p.preparedToOrder,
    supplyOnly: !!p.supplyOnly,
    receta: (p.receta as LineaDeReceta[] | undefined) ?? [],
    costoReceta: p.costoReceta ?? null,
    costoRecetaCompleto: p.costoRecetaCompleto ?? null,
    extraCostPerServing: p.extraCostPerServing != null ? Number(p.extraCostPerServing) : null,
    costoPorcion: p.costoPorcion ?? null,
    porcionesPosibles: p.porcionesPosibles ?? null,
  };
}
/** Varias señales de chat en este margen cuentan como una sola recarga */
const RAFAGA_DE_CHAT_MS = 400;
/** Si el socket se cae sin avisar, la bandeja se pone al día igual */
const RED_DE_SEGURIDAD_CHAT_MS = 60_000;

/**
 * Aviso del sistema operativo, solo si la app está en segundo plano y la
 * persona ya dio permiso (se pide desde el propio aviso en pantalla). Si no,
 * basta con el aviso dentro de la app.
 */
function avisarAlSistema(titulo: string, cuerpo: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    if (document.visibilityState === 'visible') return;
    new Notification(titulo, { body: cuerpo, tag: titulo });
  } catch { /* algunos navegadores no dejan crearlas fuera de un service worker */ }
}

/** Citas que todavía no empezaron (confirmadas por quien sea, o por confirmar) */
const ESTADOS_POR_ATENDER: AppointmentStatus[] = ['pending', 'confirmed', 'confirmed_by_ai'];
/** Llegar dentro de este margen es llegar a tiempo (si la sede no dijo el suyo) */
const TOLERANCIA_LLEGADA_MIN = 15;
/** Una cita de hace unas horas que nadie cerró todavía cuenta como "la que tiene" */
const HORAS_ATRAS_CITA_VIGENTE = 12;
/** Con estos últimos dígitos iguales, es el mismo teléfono aunque cambie el prefijo */
const DIGITOS_MINIMOS_TELEFONO = 7;
const MS_MINUTO = 60_000;

/** "sábado 27 de septiembre, 9:00 a. m." */
function cuandoHablado(ms: number) {
  return new Date(ms).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hour12: true, minute: '2-digit' });
}

/** Las citas que venían pegadas detrás de esta, para la misma clienta (el mismo bloque) */
function citasDetras(todas: Appointment[], cita: Appointment): Appointment[] {
  const detras: Appointment[] = [];
  let fin = new Date(cita.startsAt ?? `${cita.date}T${cita.time}`).getTime() + cita.durationMinutes * MS_MINUTO;
  for (;;) {
    const sig = todas.find(a => a.id !== cita.id && !detras.includes(a)
      && (cita.clientId ? a.clientId === cita.clientId : a.clientName === cita.clientName)
      && ESTADOS_POR_ATENDER.includes(a.status)
      && new Date(a.startsAt ?? `${a.date}T${a.time}`).getTime() === fin);
    if (!sig) return detras;
    detras.push(sig);
    fin += sig.durationMinutes * MS_MINUTO;
  }
}

const diaLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function mapApiAppointment(a: any): Appointment {
  const startsAt = new Date(a.startsAt);
  return {
    id: a.id, clientId: a.clientId, clientName: a.clientName, clientPhone: a.clientPhone,
    serviceId: a.serviceId ?? '', serviceName: a.serviceName, serviceCategory: a.serviceCategory,
    // El día en la hora de aquí, igual que la hora: en UTC una cita de las 8 p. m. caía al día siguiente
    date: diaLocal(startsAt), time: startsAt.toTimeString().slice(0, 5),
    durationMinutes: a.durationMinutes, bufferMinutes: a.bufferMinutes,
    price: Number(a.price), currencyCode: a.currencyCode, selectedPriceTierName: a.selectedPriceTierName,
    depositPaid: Number(a.depositPaid ?? 0), staffName: a.staffName,
    depositMethod: a.depositMethod ?? null, depositReference: a.depositReference ?? null,
    adelantoEstado: a.adelantoEstado ?? null, adelantoVenceEn: a.adelantoVenceEn ?? null,
    adelantoRegistradoPor: a.adelantoRegistradoPor ?? null,
    status: a.status, channel: a.channel, notes: a.notes, createdAt: a.createdAt,
    startsAt: a.startsAt, completedAt: a.completedAt ?? undefined,
    arrivedAt: a.arrivedAt ?? undefined, originalStartsAt: a.originalStartsAt ?? undefined,
    sinCita: !!a.sinCita, bookedByAssistant: !!a.bookedByAssistant, createdByName: a.createdByName ?? null, vitrinaChatId: a.vitrinaChatId ?? null,
    confirmadaPor: a.confirmadaPor ?? null,
    fueraDeHorario: !!a.fueraDeHorario,
    staffId: a.staffId ?? null,
    locationId: a.locationId ?? null,
    cambioEspecialistaDe: a.cambioEspecialistaDe ?? null, cambioRespuesta: a.cambioRespuesta ?? null,
    domicilio: a.domicilio ?? null,
    trasladoPrecio: Number(a.trasladoPrecio ?? 0),
    trasladoAntesMin: a.trasladoAntesMin ?? 0,
    trasladoDespuesMin: a.trasladoDespuesMin ?? 0,
  };
}
function mapApiConversation(c: any): Conversation {
  return {
    id: c.id, clientId: c.clientId, clientName: c.clientName,
    locationId: c.locationId ?? undefined, sedePorElegir: !!c.sedePorElegir,
    laEmpezoElNegocio: c.laEmpezoElNegocio ?? null,
    clientHandle: c.clientHandle, clientPhone: c.clientPhone,
    clientAvatar: urlDeFoto(c.clientAvatar) ?? `https://ui-avatars.com/api/?name=${encodeURIComponent(c.clientName)}&background=e2e8f0&color=475569`,
    // Un backend que aún no la manda: la del chat era la del canal
    fotoDelCanal: urlDeFoto(c.fotoDelCanal !== undefined ? c.fotoDelCanal : c.clientAvatar) ?? undefined,
    channel: c.channel, status: c.status, lastMessage: c.lastMessage ?? '',
    lastMessageTime: c.lastMessageAt ? new Date(c.lastMessageAt).toLocaleTimeString('es', { hour: 'numeric', hour12: true, minute: '2-digit' }) : '',
    unreadCount: c.unreadCount ?? 0, serviceInterest: c.serviceInterest,
    lastMessageAt: c.lastMessageAt ?? undefined,
    windowExpiresAt: c.windowExpiresAt ?? null,
    fueraDeHorarioHasta: c.fueraDeHorarioHasta ?? null, fueraDeHorarioPor: c.fueraDeHorarioPor ?? null,
    fueraDeHorarioPedido: c.fueraDeHorarioPedido ?? null, fueraDeHorarioPedidoEn: c.fueraDeHorarioPedidoEn ?? null,
    silenciadaHasta: c.silenciadaHasta ?? null, bloqueada: !!c.bloqueada, bloqueadaPor: c.bloqueadaPor ?? null,
    especialista: c.especialista ? { userId: c.especialista.id, nombre: c.especialista.name, staffId: c.especialista.staffId ?? null } : null,
    especialistaDesde: c.especialistaDesde ?? null, especialistaPor: c.especialistaPor ?? null,
    especialistaPausadaAt: c.especialistaPausadaAt ?? null, especialistaPausaMotivo: c.especialistaPausaMotivo ?? null,
    masAntiguos: !!c.masAntiguos,
    // Los borrados vienen sin contenido (salvo para el super admin): se muestran como aviso
    messages: (c.messages ?? []).map(mapApiMensaje),
  };
}
/** Un mensaje del chat como lo usa la pantalla */
function mapApiMensaje(m: any): ChatMessage {
  return {
    id: m.id, sender: m.sender, text: m.text ?? '', timestamp: m.createdAt,
    isAiGenerated: m.isAiGenerated, isSuggestion: !!m.isSuggestion, enviarSolaEn: m.enviarSolaEn ?? null,
    deliveryStatus: m.deliveryStatus ?? null, failureReason: m.failureReason ?? null,
    tipo: m.contentType ?? 'texto', adjunto: m.adjunto ?? null,
    reaccion: m.reaction ?? null, eliminado: !!m.deletedAt, origen: m.origin ?? null,
    autorNombre: m.autorNombre ?? null, conducta: m.contentData?.conducta ?? null,
    fotoCatalogo: m.contentData?.fotoCatalogo ?? null,
  };
}

/**
 * La bandeja trae solo los últimos mensajes de cada chat. Lo más viejo que
 * ya se pidió al abrir un chat («Ver mensajes anteriores») no se pierde
 * cuando la bandeja se recarga: se queda delante de lo que llegó.
 */
function conservarAnteriores(nuevas: Conversation[], antes: Conversation[]): Conversation[] {
  const previas = new Map(antes.map(c => [c.id, c]));
  return nuevas.map(n => {
    const v = previas.get(n.id);
    const primero = n.messages[0]?.timestamp;
    if (!v || !primero) return n;
    const ids = new Set(n.messages.map(m => m.id));
    const viejos = v.messages.filter(m => !ids.has(m.id) && !m.id.startsWith('temp_') && m.timestamp < primero);
    if (!viejos.length) return n;
    // Lo que queda más atrás lo dice lo último que se pidió de ese chat
    return { ...n, messages: [...viejos, ...n.messages], masAntiguos: v.masAntiguos };
  });
}
function mapApiBotConfig(b: any): BotChannelConfig {
  return {
    id: b.channel as CommunicationChannel, name: b.name, enabled: b.enabled,
    actividad: b.actividad ?? { respondidos: 0, sugerencias: 0, citas: 0, enAtencion: 0, ultimaRespuesta: null },
    welcomeMessage: b.welcomeMessage ?? '', offHoursMessage: b.offHoursMessage ?? '',
    channelIdentifier: b.channelIdentifier ?? '', cuentaNombre: b.cuentaNombre ?? null,
    conexion: b.conexion ?? null, conectadoEn: b.conectadoEn ?? null,
    locationId: b.locationId ?? null, todasLasSedes: !!b.todasLasSedes, usarListas: b.usarListas ?? true,
  };
}
function mapApiTrack(t: any): LoungeTrack {
  return {
    id: t.id, title: t.title, artist: t.artist, album: t.album,
    durationSeconds: t.durationSeconds,
    coverUrl: t.coverUrl ?? `https://picsum.photos/seed/${t.id}/300/300`,
    vibe: t.vibe, source: t.source, externalUrl: t.externalUrl,
    youtubeId: t.youtubeId, spotifyUri: t.spotifyUri, dedicatedForClientName: t.dedicatedForClientName,
  };
}
function mapApiPriceList(pl: any): PriceList {
  return {
    id: pl.id,
    name: pl.name,
    description: pl.description,
    isDefault: pl.isDefault ?? false,
    // Las reglas como las guarda el servidor. Antes se leían campos que no
    // existen (contextKey, modifierType): al editar una lista, sus reglas
    // llegaban vacías y se perdían al guardar
    rules: (pl.rules ?? []).map((r: any): PriceListRule => {
      const n = (v: any) => (v === null || v === undefined ? undefined : Number(v));
      return {
        id: r.id, target: r.target,
        serviceCategoryKey: r.serviceCategoryKey ?? undefined, productCategoryKey: r.productCategoryKey ?? undefined,
        serviceId: r.serviceId ?? undefined, productId: r.productId ?? undefined,
        fixedPrice: n(r.fixedPrice), discountPercent: n(r.discountPercent), priceMultiplier: n(r.priceMultiplier),
        varianteNombre: r.varianteNombre ?? undefined,
      };
    }),
    clientCount: pl._count?.clients ?? pl.clientCount ?? 0,
    startDate: pl.startDate ? String(pl.startDate).slice(0, 10) : undefined,
    endDate: pl.endDate ? String(pl.endDate).slice(0, 10) : undefined,
    active: pl.active ?? true,
    etiqueta: pl.etiqueta ?? null,
    aiInforma: pl.aiInforma ?? false,
  };
}

const FALLBACK_TRACK: LoungeTrack = {
  id: 'fallback', title: 'Sin pistas', artist: 'Añade música al Lounge',
  durationSeconds: 0, coverUrl: 'https://picsum.photos/seed/lounge/300/300',
  vibe: 'ambient', source: 'salon_radio',
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated: conSesion, currentUser: quienEntro } = useAuth();
  // La especialista tiene su propia app (Mis citas): no se le carga nada del salón
  const isAuthenticated = conSesion && quienEntro?.role !== 'especialista';

  /* Si iOS recarga la app al volver de otra (lo hace cuando necesita memoria),
     se vuelve a la misma pantalla en vez de empezar de cero */
  const [currentScreen, setCurrentScreen] = useState<ScreenName>(() => {
    try {
      // Al tocar una notificación se abre /app/?ir=chats
      const ir = new URLSearchParams(window.location.search).get('ir');
      if (ir) return ir as ScreenName;
      return (sessionStorage.getItem('lalan.pantallaActual') as ScreenName) || 'dashboard';
    } catch { return 'dashboard'; }
  });
  /* Lo que hay que abrir dentro de la pantalla (el informe, el chat, la cita de la notificación) */
  const abrirDentro = (aviso?: string | null, conversacion?: string | null) => {
      // «Pidió fotos de un servicio que no tiene»: abre ese servicio en el catálogo para subirlas
      if (aviso?.startsWith('servicio:')) setCatalogDeepLink({ serviceId: aviso.slice('servicio:'.length) });
      // Una cita o una clienta: la Agenda y Clientas las abren al montarse (ABRIR_CITA, ABRIR_CLIENTA)
      // Si ya está en esa pantalla (o con otra cita/ficha abierta), el evento le avisa que abra esta
      else if (aviso?.startsWith('cita:')) { try { sessionStorage.setItem('lalan.abrirCita', aviso.slice('cita:'.length)); } catch { /* nada */ } window.dispatchEvent(new Event('lalan:abrir-cita')); }
      else if (aviso?.startsWith('clienta:')) { try { sessionStorage.setItem('lalan.abrirClienta', aviso.slice('clienta:'.length)); } catch { /* nada */ } window.dispatchEvent(new Event('lalan:abrir-clienta')); }
      // Una clienta en plan de seguimiento contó algo: su ficha con el plan abierto
      else if (aviso?.startsWith('plan:')) { try { sessionStorage.setItem('lalan.abrirClienta', aviso.slice('plan:'.length)); sessionStorage.setItem('lalan.abrirPlan', aviso.slice('plan:'.length)); } catch { /* nada */ } window.dispatchEvent(new Event('lalan:abrir-clienta')); }
      // «Lalan entró a tu salón»: abre Ajustes en esa sección (Mi cuenta → Lalan en tu salón)
      // Un proveedor contestó o Lalan espera tu sí: abre ese pedido en Compras
      // Ya cotizaron los proveedores de una comparación: abre la comparación, donde se elige
      else if (aviso?.startsWith('comparacion:')) { try { sessionStorage.setItem(ABRIR_PEDIDO, aviso); } catch { /* nada */ } window.dispatchEvent(new Event(EVENTO_ABRIR_PEDIDO)); }
      else if (aviso?.startsWith('pedido:')) { try { sessionStorage.setItem(ABRIR_PEDIDO, aviso.slice('pedido:'.length)); } catch { /* nada */ } window.dispatchEvent(new Event(EVENTO_ABRIR_PEDIDO)); }
      // Renta automática: abre Equipo → Especialistas → Pagos con su recibo abierto
      else if (aviso?.startsWith('pagos-especialistas:')) {
        try {
          sessionStorage.setItem('lalan_ajustes_seccion', 'equipo');
          sessionStorage.setItem('lalan.abrirEspecialistas', 'pagos');
          sessionStorage.setItem('lalan.abrirPagoDe', aviso.slice('pagos-especialistas:'.length));
        } catch { /* nada */ }
        window.dispatchEvent(new CustomEvent('lalan:abrir-especialistas', { detail: 'pagos' }));
      }
      else if (aviso?.startsWith('ajustes:')) { try { sessionStorage.setItem('lalan_ajustes_seccion', aviso.slice('ajustes:'.length)); } catch { /* nada */ } }
      else if (aviso) { try { sessionStorage.setItem('lalan.abrirAviso', aviso); } catch { /* nada */ } window.dispatchEvent(new Event('lalan:abrir-aviso')); }
      if (conversacion) setActiveConversationId(conversacion);
  };
  /* Con la app ya abierta, la notificación le pide ir a una pantalla */
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has('ir')) {
        // Si antes hay que entrar con la clave, al entrar se vuelve aquí (no al inicio)
        guardarDestino(u.searchParams.get('ir') ?? '');
        abrirDentro(u.searchParams.get('aviso'), u.searchParams.get('conversacion'));
        ['ir', 'aviso', 'conversacion'].forEach(k => u.searchParams.delete(k));
        window.history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch { /* nada */ }
    /* Con la app instalada ya abierta (Android, PC), un enlace de un aviso la
       trae al frente en vez de abrir otra ventana (launch_handler del manifiesto) */
    try {
      (window as any).launchQueue?.setConsumer((p: { targetURL?: string }) => {
        if (!p?.targetURL) return;
        const d = new URL(p.targetURL);
        const ir = d.searchParams.get('ir');
        if (!ir) return;
        setCurrentScreen(ir as ScreenName);
        abrirDentro(d.searchParams.get('aviso'), d.searchParams.get('conversacion'));
      });
    } catch { /* nada */ }
    if (!('serviceWorker' in navigator)) return;
    const oir = (e: MessageEvent) => {
      if (e.data?.tipo !== 'ir' || !e.data.pantalla) return;
      setCurrentScreen(e.data.pantalla as ScreenName);
      abrirDentro(e.data.aviso, e.data.conversacion);
    };
    navigator.serviceWorker.addEventListener('message', oir);
    return () => navigator.serviceWorker.removeEventListener('message', oir);
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem('lalan.pantallaActual', currentScreen); } catch { /* sin almacenamiento: se vive sin ello */ }
  }, [currentScreen]);
  const [screenHistory, setScreenHistory] = useState<ScreenName[]>([]);
  const navigateTo = useCallback((screen: ScreenName) => {
    // Ya está ahí: no se apila otra vez (Atrás no debe volver a la misma pantalla)
    if (screen === currentScreen) return;
    setScreenHistory(h => [...h, currentScreen]);
    setCurrentScreen(screen);
  }, [currentScreen]);
  const [catalogDeepLink, setCatalogDeepLink] = useState<{ serviceId?: string; productId?: string; tab?: 'config' | 'recipe' } | null>(null);
  const clearCatalogDeepLink = useCallback(() => setCatalogDeepLink(null), []);
  const navigateToCatalog = useCallback((opts: { serviceId?: string; productId?: string; tab?: 'config' | 'recipe' }) => {
    setCatalogDeepLink(opts);
    setScreenHistory(h => [...h, currentScreen]);
    setCurrentScreen('catalog');
  }, [currentScreen]);
  /* La campana y Mi actividad piden ir a una pantalla: como tocar el push, pero dejando volver con Atrás */
  const abrirDentroRef = useRef(abrirDentro);
  abrirDentroRef.current = abrirDentro;
  useEffect(() => {
    const ir = (e: Event) => {
      const d = (e as CustomEvent<{ pantalla?: string; aviso?: string | null; conversacion?: string | null }>).detail ?? {};
      if (!d.pantalla) return;
      navigateTo(d.pantalla as ScreenName);
      abrirDentroRef.current(d.aviso, d.conversacion);
    };
    window.addEventListener(EVENTO_IR, ir);
    return () => window.removeEventListener(EVENTO_IR, ir);
  }, [navigateTo]);
  const goBack = useCallback(() => {
    setScreenHistory(h => {
      const prev = h[h.length - 1];
      if (prev) setCurrentScreen(prev);
      return h.slice(0, -1);
    });
  }, []);

  const [clients, setClients] = useState<Client[]>([]);
  /* Para poder mirar la lista actual desde un callback sin meterla en sus
     dependencias (y sin rehacerlo en cada tecla que cambie una ficha). */
  const clientsRef = useRef<Client[]>([]);
  useEffect(() => { clientsRef.current = clients; }, [clients]);
  const [services, setServices] = useState<SalonService[]>([]);
  const [products, setProducts] = useState<SalonProduct[]>([]);
  const [categorias, setCategorias] = useState<CategoriaCatalogo[]>([]);
  const recargarCatalogo = useCallback(async () => {
    const [svcs, prods] = await Promise.all([api.get<any[]>('/services').catch(() => null), api.get<any[]>('/products').catch(() => null)]);
    if (svcs) setServices(svcs.map(mapApiService));
    if (prods) setProducts(prods.map(mapApiProduct));
  }, []);
  const cargarCategorias = useCallback(async () => {
    const l = await api.get<CategoriaCatalogo[]>('/categories').catch(() => null);
    if (l) setCategorias(l);
  }, []);
  const categoriasDe = useCallback(
    (kind: TipoCategoria) => categorias.filter(c => c.kind === kind && c.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [categorias],
  );
  const categoriaPorClave = useCallback(
    (kind: TipoCategoria, key: string) => categorias.find(c => c.kind === kind && c.key === key),
    [categorias],
  );
  const crearCategoria = useCallback(async (dto: { kind: TipoCategoria; name: string; icon?: string | null; loungeRole?: PapelEnLounge }) => {
    const nueva = await api.post<CategoriaCatalogo>('/categories', { ...dto, icon: dto.icon || undefined });
    setCategorias(l => [...l, nueva]);
    return nueva;
  }, []);
  const editarCategoria = useCallback(async (id: string, dto: Partial<Pick<CategoriaCatalogo, 'name' | 'icon' | 'loungeRole' | 'active' | 'sortOrder'>>) => {
    const c = await api.patch<CategoriaCatalogo>(`/categories/${id}`, dto);
    setCategorias(l => l.map(x => (x.id === id ? c : x)));
    // Renombrar cambia el nombre copiado en servicios y productos
    if (dto.name !== undefined) {
      setServices(l => l.map(x => (c.kind === 'service' && x.category === c.key ? { ...x, categoryName: c.name } : x)));
      setProducts(l => l.map(x => (c.kind === 'product' && x.category === c.key ? { ...x, categoryName: c.name } : x)));
    }
    return c;
  }, []);
  const quitarCategoria = useCallback(async (id: string) => {
    const r = await api.delete<{ borrada: boolean; desactivada: boolean; motivo: string | null }>(`/categories/${id}`);
    if (r?.borrada) setCategorias(l => l.filter(x => x.id !== id));
    else setCategorias(l => l.map(x => (x.id === id ? { ...x, active: false } : x)));
    return r?.motivo ?? null;
  }, []);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  // Para leer la bandeja de ahora desde un callback estable
  const conversationsRef = useRef<Conversation[]>([]);
  conversationsRef.current = conversations;
  const [botConfigs, setBotConfigs] = useState<BotChannelConfig[]>([]);
  const [loungeTracks, setLoungeTracks] = useState<LoungeTrack[]>([FALLBACK_TRACK]);
  const [isLoadingClients, setIsLoadingClients] = useState(false);
  const [clientsHasMore, setClientsHasMore] = useState(false);
  const [clientsTotal, setClientsTotal] = useState<number | null>(null);

  /* El cursor NO se saca de la última del array.
     Al buscar se cuelan clientas de cualquier punto del directorio, así que
     la última de la lista puede ser una que vino de una búsqueda y no el
     punto donde se quedó la paginación. Por eso la frontera se guarda
     aparte, y solo la mueve cargarMasClientas. */
  const cursorClientasRef = useRef<string | null>(null);
  const cargandoClientasRef = useRef(false);
  const [settings, setSettings] = useState<SalonBusinessSettings>(INITIAL_SETTINGS);
  const [systemLogs, setSystemLogs] = useState<SystemLog[]>(INITIAL_SYSTEM_LOGS);
  const [metricsPeriod, setMetricsPeriod] = useState<'day' | 'week' | 'month'>('day');
  const [priceLists, setPriceLists] = useState<PriceList[]>([]);
  const [isLoadingPriceLists, setIsLoadingPriceLists] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    const load = async () => {
      setIsLoadingClients(true);
      try {
        const [cls, svcs, prods, apts, convs, bots, tracks, cats, monedas] = await Promise.allSettled([
          api.get<any>(`/clients?limit=${CLIENTAS_POR_PAGINA}`),
          api.get<any[]>('/services'),
          api.get<any[]>('/products'),
          api.get<any[]>('/appointments'),
          api.get<any[]>('/conversations'),
          api.get<any[]>('/bots'),
          api.get<any[]>('/lounge/tracks'),
          api.get<CategoriaCatalogo[]>('/categories'),
          // La moneda del salón y sus tasas: todos los montos se enseñan en ella
          api.get<Currency[]>('/currencies'),
        ]);
        if (monedas.status === 'fulfilled') setCurrencies(monedas.value ?? []);
        if (cats.status === 'fulfilled') setCategorias(cats.value);
        if (cls.status === 'fulfilled') {
          // Ya no llega un array pelado sino { items, hasMore, nextCursor }
          const pagina = cls.value?.items ?? [];
          setClients(pagina.map(mapApiClient));
          setClientsHasMore(!!cls.value?.hasMore);
          setClientsTotal(typeof cls.value?.total === 'number' ? cls.value.total : null);
          cursorClientasRef.current = cls.value?.nextCursor ?? null;
        }
        if (svcs.status === 'fulfilled') setServices(svcs.value.map(mapApiService));
        if (prods.status === 'fulfilled') setProducts(prods.value.map(mapApiProduct));
        if (apts.status === 'fulfilled') setAppointments(apts.value.map(mapApiAppointment));
        if (convs.status === 'fulfilled') setConversations(c => conservarAnteriores(convs.value.map(mapApiConversation), c));
        if (bots.status === 'fulfilled') setBotConfigs(bots.value.map(mapApiBotConfig));
        if (tracks.status === 'fulfilled' && (tracks.value as any[]).length > 0)
          setLoungeTracks((tracks.value as any[]).map(mapApiTrack));
      } catch (e) { console.error('Failed to load app data', e); }
      finally { setIsLoadingClients(false); }
    };
    load();
  }, [isAuthenticated]);

  /**
   * Los parámetros del salón vienen del servidor, no de los valores de
   * fábrica.
   *
   * Hasta ahora Ajustes arrancaba con la plantilla de ejemplo y su botón de
   * guardar solo escribía en memoria: al recargar volvía todo atrás. Un
   * botón que dice "Guardar" y no guarda es peor que uno que falla, porque
   * nadie lo descubre hasta que confía en él.
   */
  useEffect(() => {
    if (!isAuthenticated) return;
    api.get<any>('/salon/sede')
      .then(d => setSettings(s => {
        const limpio: any = {};
        // Lo que el servidor no sepa —o venga en null— conserva lo que ya
        // había: así un campo que aún no existe en la base no borra el valor
        // que la pantalla estaba enseñando.
        for (const [k, v] of Object.entries(d ?? {})) {
          if (v !== null && v !== undefined && k in s) limpio[k] = v;
        }
        return { ...s, ...limpio };
      }))
      .catch(() => { /* sin conexión se sigue con lo que hay */ });
  }, [isAuthenticated]);

  // Las métricas las pide la propia pantalla (hooks/useMetricas): así se
  // actualizan en vivo solo mientras alguien las está mirando.

  /**
   * La siguiente página del directorio.
   *
   * El candado de `cargandoClientasRef` importa más de lo que parece: el
   * scroll infinito dispara esto en cada píxel que se mueve la lista, y sin
   * él saldrían seis peticiones para la misma página.
   */
  const cargarMasClientas = useCallback(async () => {
    if (cargandoClientasRef.current) return;
    cargandoClientasRef.current = true;
    setIsLoadingClients(true);
    try {
      const cursor = cursorClientasRef.current;
      const res = await api.get<any>(`/clients?limit=${CLIENTAS_POR_PAGINA}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      const pagina: any[] = res?.items ?? [];
      setClients(prev => fundirClientas(prev, pagina.map(mapApiClient)));
      setClientsHasMore(!!res?.hasMore);
      cursorClientasRef.current = res?.nextCursor ?? null;
    } catch {
      // Sin red no se inventa nada: se queda lo que ya había
    } finally {
      cargandoClientasRef.current = false;
      setIsLoadingClients(false);
    }
  }, []);

  /**
   * Buscar en TODO el directorio, no solo en lo cargado.
   *
   * Lo que encuentra se suma al caché. La pantalla sigue filtrando en local
   * sobre ese caché, así que mientras haya texto se ven las coincidencias y
   * al borrarlo aparecen todas — incluidas las que trajo la búsqueda.
   *
   * No toca el cursor: esto no es avanzar por el directorio, es pescar.
   */
  const buscarClientas = useCallback(async (texto: string) => {
    const q = texto.trim();
    if (!q) return;
    try {
      const res = await api.get<any>(`/clients?limit=${CLIENTAS_POR_PAGINA}&q=${encodeURIComponent(q)}`);
      const encontradas: any[] = res?.items ?? [];
      if (encontradas.length) {
        setClients(prev => fundirClientas(prev, encontradas.map(mapApiClient)));
      }
    } catch { /* la lista local sigue sirviendo */ }
  }, []);

  const addClient = useCallback(async (data: Omit<Client, 'id' | 'registeredDate'>): Promise<Client> => {
    const res = await api.post<any>('/clients', {
      name: data.name, phone: data.phone,
      email: data.email || undefined,
      avatar: data.avatar,
      preferredChannel: data.preferredChannel, tags: data.tags,
      beautyNotes: data.beautyNotes || undefined,
      medicalOrAllergyNotes: data.medicalOrAllergyNotes || undefined,
      hospitalityPrefs: data.hospitality,
      trato: data.trato || undefined,
      tratoPersonal: data.tratoPersonal?.trim() || undefined,
      cumpleanos: data.cumpleanos || undefined,
    });
    const client = mapApiClient(res);
    setClients(c => [client, ...c.filter(x => x.id !== client.id)]);
    setClientsTotal(t => (t === null ? t : t + 1));
    return client;
  }, []);
  const updateClient = useCallback(async (id: string, updated: Partial<Client>) => {
    const payload: Record<string, any> = {};
    if (updated.name !== undefined)                   payload.name = updated.name;
    if (updated.phone !== undefined)                  payload.phone = updated.phone;
    if (updated.email !== undefined)                  payload.email = updated.email || undefined;
    if (updated.avatar !== undefined)                 payload.avatar = updated.avatar;
    if (updated.preferredChannel !== undefined)       payload.preferredChannel = updated.preferredChannel;
    if (updated.tags !== undefined)                   payload.tags = updated.tags;
    if (updated.beautyNotes !== undefined)            payload.beautyNotes = updated.beautyNotes || undefined;
    if (updated.medicalOrAllergyNotes !== undefined)  payload.medicalOrAllergyNotes = updated.medicalOrAllergyNotes || undefined;
    if (updated.hospitality !== undefined)            payload.hospitalityPrefs = updated.hospitality;
    if (updated.trato !== undefined)                  payload.trato = updated.trato || null;
    if (updated.tratoPersonal !== undefined)          payload.tratoPersonal = updated.tratoPersonal?.trim() || null;
    if (updated.cumpleanos !== undefined)             payload.cumpleanos = updated.cumpleanos || '';
    if (updated.direcciones !== undefined)            payload.direcciones = updated.direcciones;
    const res = await api.patch<any>(`/clients/${id}`, payload);
    setClients(c => c.map(x => x.id === id ? mapApiClient(res) : x));
  }, []);
  const deleteClient = useCallback(async (id: string) => {
    await api.delete(`/clients/${id}`);
    setClients(c => c.filter(x => x.id !== id));
    setClientsTotal(t => (t === null ? t : Math.max(0, t - 1)));
  }, []);
  const restaurarClienta = useCallback(async (id: string) => {
    const client = mapApiClient(await api.post<any>(`/clients/${id}/restaurar`, {}));
    setClients(c => [client, ...c.filter(x => x.id !== id)]);
    setClientsTotal(t => (t === null ? t : t + 1));
    return client;
  }, []);

  const addService = useCallback(async (data: Omit<SalonService, 'id'>) => {
    const res = await api.post<any>('/services', {
      name: data.name, category: data.category, categoryName: data.categoryName,
      basePrice: data.price, currencyCode: data.currencyCode || undefined, durationMinutes: data.durationMinutes,
      icon: data.icon, color: data.color, popular: data.popular,
      description: data.description, lalanDice: data.lalanDice?.trim() || undefined, aiAvailable: data.aiAvailable, priceTiers: data.priceTiers,
      aiPrecio: data.aiPrecio,
      enVitrina: data.enVitrina, vitrinaPrecio: data.vitrinaPrecio,
    });
    const creado = mapApiService(res);
    setServices(s => [...s, creado]);
    return creado;
  }, []);
  const updateService = useCallback(async (id: string, updated: Partial<SalonService>) => {
    const payload: Record<string, any> = {};
    if (updated.name !== undefined)            payload.name = updated.name;
    if (updated.category !== undefined)        payload.category = updated.category;
    if (updated.categoryName !== undefined)    payload.categoryName = updated.categoryName;
    if (updated.price !== undefined)           payload.basePrice = updated.price; // map frontend→backend
    if (updated.durationMinutes !== undefined) payload.durationMinutes = updated.durationMinutes;
    if (updated.icon !== undefined)            payload.icon = updated.icon;
    if (updated.color !== undefined)           payload.color = updated.color;
    if (updated.popular !== undefined)         payload.popular = updated.popular;
    if (updated.description !== undefined)     payload.description = updated.description || undefined;
    // Vacío se guarda vacío: así la dueña puede borrarlo
    if (updated.lalanDice !== undefined)       payload.lalanDice = updated.lalanDice.trim();
    if (updated.aiAvailable !== undefined)     payload.aiAvailable = updated.aiAvailable;
    if (updated.enVitrina !== undefined)       payload.enVitrina = updated.enVitrina;
    if (updated.priceTiers !== undefined)      payload.priceTiers = updated.priceTiers;
    if (updated.currencyCode !== undefined)    payload.currencyCode = updated.currencyCode;
    if (updated.aiPrecio !== undefined)        payload.aiPrecio = updated.aiPrecio;
    if (updated.vitrinaPrecio !== undefined)   payload.vitrinaPrecio = updated.vitrinaPrecio;
    const res = await api.patch<any>(`/services/${id}`, payload);
    setServices(s => s.map(x => x.id === id ? mapApiService(res) : x));
  }, []);
  const deleteService = useCallback(async (id: string) => {
    await api.delete(`/services/${id}`);
    setServices(s => s.filter(x => x.id !== id));
  }, []);
  const toggleServiceAi = useCallback(async (id: string, aiAvailable: boolean) => {
    // Dentro de una sede el cambio puede separar una copia para ella (otro id)
    const res = await api.patch<any>(`/services/${id}/ai`, { aiAvailable });
    setServices(s => s.map(x => x.id === id ? (res?.id ? mapApiService(res) : { ...x, aiAvailable }) : x));
  }, []);
  const copiarServicio = useCallback(async (id: string, sedes: string[]) => {
    await api.post(`/services/${id}/copiar`, { sedes });
    // En "Todas las sedes" las copias se ven en la lista; dentro de una sede, nada cambia aquí
    const svcs = await api.get<any[]>('/services').catch(() => null);
    if (svcs) setServices(svcs.map(mapApiService));
  }, []);

  // Se recarga la lista: el del salón lleva la lista a sus copias de sede
  const recargarServicios = useCallback(async () => {
    const svcs = await api.get<any[]>('/services').catch(() => null);
    if (svcs) setServices(svcs.map(mapApiService));
  }, []);
  const ponerEspecialistasServicio = useCallback(async (id: string, especialistaIds: string[]) => {
    await api.put(`/services/${id}/especialistas`, { especialistaIds });
    await recargarServicios();
  }, [recargarServicios]);
  const guardarServiciosDeEspecialista = useCallback(async (staffId: string, servicioIds: string[]) => {
    await api.put(`/services/de-especialista/${staffId}`, { servicioIds });
    await recargarServicios();
  }, [recargarServicios]);

  // La respuesta puede ser la copia de la sede (otro id): reemplaza al que se tocó, como al editarlo
  const fotoDeServicio = useCallback(async (id: string, res: any) => {
    const listo = mapApiService(res);
    setServices(s => (s.some(x => x.id === listo.id) ? s.map(x => (x.id === listo.id ? listo : x)) : s.map(x => (x.id === id ? listo : x))));
    return listo;
  }, []);
  const ponerFotoServicio = useCallback(async (id: string, dataUrl: string) =>
    fotoDeServicio(id, await api.put<any>(`/services/${id}/foto`, { imagen: dataUrl })), [fotoDeServicio]);
  const quitarFotoServicio = useCallback(async (id: string) =>
    fotoDeServicio(id, await api.delete<any>(`/services/${id}/foto`)), [fotoDeServicio]);
  const galeriaServicio = useCallback(async (id: string, cambio: CambioDeGaleria) =>
    fotoDeServicio(id, await cambiarGaleria('services', id, cambio)), [fotoDeServicio]);

  const preciosServicioEnSedes = useCallback(async (id: string, sedes: PrecioEnSede[]) => {
    const svcs = await api.patch<any[]>(`/services/${id}/precios-sede`, { sedes });
    if (Array.isArray(svcs)) setServices(svcs.map(mapApiService));
  }, []);
  const preciosProductoEnSedes = useCallback(async (id: string, sedes: PrecioEnSede[]) => {
    const p = mapApiProduct(await api.patch<any>(`/products/${id}/precios-sede`, { sedes }));
    setProducts(l => l.map(x => (x.id === id ? p : x)));
  }, []);

  const addProduct = useCallback(async (data: Omit<SalonProduct, 'id'>, sedeDelStock?: string) => {
    const res = await api.post<any>('/products', {
      name: data.name, category: data.category, categoryName: data.categoryName,
      sku: data.sku, basePrice: data.basePrice, currencyCode: data.currencyCode || undefined, stock: data.stock ?? 0,
      // Las existencias iniciales entran en una sede (con la sede activa, el servidor ya sabe cuál)
      locationId: sedeDelStock || undefined,
      unit: data.unit ?? 'unit',
      unitQty: data.unitQty ?? undefined,
      unitQtyUnit: data.unitQtyUnit ?? undefined,
      costPrice: data.costPrice ?? undefined,
      minStock: data.minStock ?? undefined,
      alertThreshold: data.alertThreshold ?? undefined,
      hasLotTracking: data.hasLotTracking ?? undefined,
      lotStrategy: data.lotStrategy ?? undefined,
      description: data.description || undefined,
      lalanDice: data.lalanDice?.trim() || undefined,
      aiAvailable: data.aiAvailable, priceTiers: data.priceTiers ?? [],
      enVitrina: data.enVitrina, vitrinaPrecio: data.vitrinaPrecio,
      preparedToOrder: data.preparedToOrder ?? false,
      supplyOnly: data.supplyOnly ?? false,
      extraCostPerServing: data.extraCostPerServing ?? undefined,
    });
    const creado = mapApiProduct(res);
    setProducts(p => [...p, creado]);
    return creado;
  }, []);
  const guardarRecetaProducto = useCallback(async (productId: string, receta: LineaDeReceta[]) => {
    const res = await api.put<any>(`/products/${productId}/recipe`, {
      ingredientes: receta.map(r => ({ ingredientId: r.ingredientId, quantity: r.quantity, unit: r.unit, notes: r.notes || undefined })),
    });
    const p = mapApiProduct(res);
    setProducts(l => l.map(x => (x.id === productId ? p : x)));
    return p;
  }, []);
  const updateProduct = useCallback(async (id: string, updated: Partial<SalonProduct>) => {
    const payload: Record<string, any> = {};
    if (updated.name !== undefined)         payload.name = updated.name;
    if (updated.category !== undefined)     payload.category = updated.category;
    if (updated.categoryName !== undefined) payload.categoryName = updated.categoryName;
    if (updated.sku !== undefined)          payload.sku = updated.sku;
    if (updated.basePrice !== undefined)    payload.basePrice = updated.basePrice;
    if (updated.description !== undefined)  payload.description = updated.description || undefined;
    if (updated.lalanDice !== undefined)    payload.lalanDice = updated.lalanDice.trim();
    if (updated.aiAvailable !== undefined)    payload.aiAvailable = updated.aiAvailable;
    if (updated.enVitrina !== undefined)      payload.enVitrina = updated.enVitrina;
    if (updated.vitrinaPrecio !== undefined)  payload.vitrinaPrecio = updated.vitrinaPrecio;
    if (updated.priceTiers !== undefined)     payload.priceTiers = updated.priceTiers;
    if (updated.unit !== undefined)           payload.unit = updated.unit;
    if (updated.unitQty !== undefined)        payload.unitQty = updated.unitQty;
    if (updated.unitQtyUnit !== undefined)    payload.unitQtyUnit = updated.unitQtyUnit;
    if (updated.costPrice !== undefined)      payload.costPrice = updated.costPrice;
    if (updated.minStock !== undefined)       payload.minStock = updated.minStock;
    if (updated.alertThreshold !== undefined) payload.alertThreshold = updated.alertThreshold;
    if (updated.hasLotTracking !== undefined) payload.hasLotTracking = updated.hasLotTracking;
    if (updated.lotStrategy !== undefined)    payload.lotStrategy = updated.lotStrategy;
    if (updated.preparedToOrder !== undefined) payload.preparedToOrder = updated.preparedToOrder;
    if (updated.currencyCode !== undefined)    payload.currencyCode = updated.currencyCode;
    if (updated.supplyOnly !== undefined)      payload.supplyOnly = updated.supplyOnly;
    if (updated.extraCostPerServing !== undefined) payload.extraCostPerServing = updated.extraCostPerServing ?? 0;
    const res = await api.patch<any>(`/products/${id}`, payload);
    setProducts(p => p.map(x => x.id === id ? mapApiProduct(res) : x));
  }, []);
  const usarPrecioDelSalon = useCallback(async (id: string) => {
    const p = mapApiProduct(await api.delete<any>(`/products/${id}/precio-sede`));
    setProducts(l => l.map(x => (x.id === id ? p : x)));
    return p;
  }, []);
  const deleteProduct = useCallback(async (id: string) => {
    await api.delete(`/products/${id}`);
    setProducts(p => p.filter(x => x.id !== id));
  }, []);
  const toggleProductAi = useCallback(async (id: string, aiAvailable: boolean) => {
    await api.patch(`/products/${id}/ai`, { aiAvailable });
    setProducts(p => p.map(x => x.id === id ? { ...x, aiAvailable } : x));
  }, []);

  const ponerFotoProducto = useCallback(async (id: string, dataUrl: string) => {
    const p = mapApiProduct(await api.put<any>(`/products/${id}/foto`, { imagen: dataUrl }));
    setProducts(l => l.map(x => (x.id === id ? p : x)));
    return p;
  }, []);
  const quitarFotoProducto = useCallback(async (id: string) => {
    const p = mapApiProduct(await api.delete<any>(`/products/${id}/foto`));
    setProducts(l => l.map(x => (x.id === id ? p : x)));
    return p;
  }, []);
  const galeriaProducto = useCallback(async (id: string, cambio: CambioDeGaleria) => {
    const p = mapApiProduct(await cambiarGaleria('products', id, cambio));
    setProducts(l => l.map(x => (x.id === id ? p : x)));
    return p;
  }, []);

  const crearCita = useCallback(async (data: Omit<Appointment, 'id' | 'createdAt'> & {
    locationId?: string;
    staffId?: string;
    currencyCode?: string;
    date?: string;
    time?: string;
    /** Sede a domicilio: a dónde va la especialista */
    domicilioNuevo?: { direccion: string; referencia?: string; lat?: number; lng?: number };
    /** El traslado que puso a mano (gana a la cuenta) */
    trasladoManual?: number;
  }) => {
    const res = await api.post<any>('/appointments', {
      locationId: data.locationId || undefined,
      clientId: data.clientId || undefined,
      clientName: data.clientName,
      clientPhone: data.clientPhone,
      serviceId: data.serviceId || undefined,
      serviceName: data.serviceName,
      serviceCategory: data.serviceCategory,
      staffId: data.staffId || undefined,
      staffName: data.staffName,
      startsAt: data.startsAt ?? new Date(`${data.date ?? (data as any).date}T${data.time ?? (data as any).time}:00`).toISOString(),
      durationMinutes: data.durationMinutes,
      price: data.price,
      currencyCode: data.currencyCode || undefined,
      selectedPriceTierName: data.selectedPriceTierName || undefined,
      depositPaid: data.depositPaid ?? 0,
      channel: data.channel,
      notes: data.notes || undefined,
      ...((data as any).fueraDeHorario ? { fueraDeHorario: true } : {}),
      ...(data.domicilioNuevo ? { domicilio: data.domicilioNuevo } : {}),
      ...(data.trasladoManual != null ? { trasladoPrecio: data.trasladoManual } : {}),
    });
    setAppointments(a => [...a, mapApiAppointment(res)]);

    /* Agendar a alguien que no estaba en el CRM le abre ficha en el
       backend. Si la lista de clientas no se entera, la recién llegada
       sigue sin aparecer hasta recargar — que es exactamente la sorpresa
       que hizo falta arreglar. Se vuelve a pedir solo cuando la cita trajo
       una ficha que aquí no teníamos. */
    const fichaNueva = res?.clientId;
    if (fichaNueva && !clientsRef.current.some(c => c.id === fichaNueva)) {
      void api.get<any>(`/clients?limit=${CLIENTAS_POR_PAGINA}`)
        .then(res => setClients(prev => fundirClientas(prev, (res?.items ?? []).map(mapApiClient))))
        .catch(() => { /* la cita ya se guardó; esto es solo refrescar */ });
    }
  }, []);
  // Puente hacia loadOpenFolios, que se define bastante más abajo (necesita
  // el estado de ventas). Con el ref no hay que reordenar medio contexto.
  const loadOpenFoliosRef = useRef<(() => Promise<void>) | null>(null);

  /**
   * Devuelve el saldo que quedó pendiente, porque al marcar ATENDIENDO (y
   * también al COMPLETAR, que se puede hacer sin pasar por atendiendo) el
   * backend le abre la comanda a la clienta con el servicio adentro. Quien
   * llame decide si avisa; aquí solo se refresca el contador de comandas
   * abiertas para que el aviso rojo de Caja salga al instante.
   */
  const cambiarEstadoCita = useCallback(async (
    id: string, status: AppointmentStatus, completedAt?: string,
  ): Promise<{ saleId: string | null; saldoPendiente: number | null }> => {
    const body: Record<string, string> = { status };
    if (completedAt) body.completedAt = completedAt;
    const res = await api.patch<any>(`/appointments/${id}/status`, body);
    setAppointments(a => a.map(x => x.id === id ? { ...x, status, ...(completedAt ? { completedAt } : {}) } : x));
    // Llegó en otro horario: el backend movió la cita (y las que venían detrás) a la hora real
    if (res?.reprogramada) {
      api.get<any[]>('/appointments').then(l => setAppointments(l.map(mapApiAppointment))).catch(() => undefined);
    }
    if (status === 'attending' || status === 'completed') void loadOpenFoliosRef.current?.();
    return { saleId: res?.saleId ?? null, saldoPendiente: res?.saldoPendiente ?? null };
  }, []);

  /* ── Preguntar en pantalla ─────────────────────────────────────────
     Un diálogo propio en vez de window.confirm: se ve como el resto de la
     app, funciona en el teléfono y deja dar más de dos respuestas. */
  const [consulta, setConsulta] = useState<(Consulta & { responder: (id: string | null) => void }) | null>(null);
  const preguntar = useCallback((c: Consulta) => new Promise<string | null>(resolver => {
    setConsulta({ ...c, responder: id => { setConsulta(null); resolver(id); } });
  }), []);

  const appointmentsRef = useRef<Appointment[]>([]);
  useEffect(() => { appointmentsRef.current = appointments; }, [appointments]);
  const settingsRef = useRef(settings);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  /**
   * Marcar "en atención" a alguien que llega fuera de su hora (hoy, con cita
   * para mañana) mueve la cita a ahora. Antes de hacerlo se le dice a quien
   * atiende qué cita tenía y qué se va a mover, para que no sea sorpresa.
   */
  const updateAppointmentStatus = useCallback(async (
    id: string, status: AppointmentStatus, completedAt?: string,
  ) => {
    const cita = appointmentsRef.current.find(x => x.id === id);
    if (status === 'attending' && cita && cita.status !== 'attending') {
      const inicio = new Date(cita.startsAt ?? `${cita.date}T${cita.time}`).getTime();
      const tolerancia = (settingsRef.current.gracePeriodMinutes || TOLERANCIA_LLEGADA_MIN) * 60_000;
      if (Math.abs(Date.now() - inicio) > tolerancia) {
        const detras = citasDetras(appointmentsRef.current, cita);
        const r = await preguntar({
          titulo: 'Llegó en otro horario',
          mensaje: `${cita.clientName} tenía ${cita.serviceName} para ${cuandoHablado(inicio)}. ` +
            `Se reprogramará para ahora (${cuandoHablado(Date.now())}) para atenderla` +
            (detras.length ? `, junto con ${detras.map(d => d.serviceName).join(' y ')}, que venía${detras.length > 1 ? 'n' : ''} después.` : '.') +
            ' La hora original queda guardada.',
          opciones: [
            { id: 'atender', texto: 'Atender ahora y reprogramar', principal: true },
            { id: 'volver', texto: 'Volver' },
          ],
        });
        if (r !== 'atender') return { saleId: null, saldoPendiente: null, cancelado: true };
      }
    }
    return cambiarEstadoCita(id, status, completedAt);
  }, [cambiarEstadoCita, preguntar]);

  const confirmarCita = useCallback(async (id: string, staffId?: string | null, forzar?: boolean, avisar?: boolean) => {
    const res = await api.post<any>(`/appointments/${id}/confirmar`, {
      ...(staffId ? { staffId } : {}), ...(forzar ? { forzar: true } : {}), ...(avisar ? { avisar: true } : {}),
    });
    const cita = mapApiAppointment(res);
    setAppointments(a => a.map(x => (x.id === id ? { ...x, ...cita } : x)));
    return { cita, aviso: (res?.aviso as AvisoCita | undefined) ?? null };
  }, []);

  const registrarAdelanto = useCallback(async (id: string, datos: { monto: number; metodo: MetodoAdelanto; referencia?: string; avisar?: boolean }) => {
    const res = await api.post<any>(`/appointments/${id}/adelanto`, { ...datos, confirmar: true });
    const cita = mapApiAppointment(res);
    setAppointments(a => a.map(x => (x.id === id ? { ...x, ...cita } : x)));
    return { cita, aviso: (res?.aviso as AvisoCita | undefined) ?? null };
  }, []);

  const adelantoNoLlego = useCallback(async (id: string) => {
    const res = await api.post<{ venceEn: string }>(`/appointments/${id}/adelanto/no-llego`, {});
    setAppointments(a => a.map(x => (x.id === id ? { ...x, adelantoEstado: 'esperando', adelantoVenceEn: res?.venceEn ?? null } : x)));
  }, []);

  /**
   * Antes de crear una cita, mirar si esa clienta ya tiene una por venir.
   * El caso típico: tenía cita mañana, hoy se presentó, y quien la recibe no
   * lo sabe y le crea otra. Se le pregunta: ¿vino antes? → se atiende la que
   * ya tenía (y se mueve a ahora); ¿es otra? → se crea igual.
   */
  const addAppointment = useCallback(async (data: Parameters<typeof crearCita>[0]) => {
    const digitos = (data.clientPhone ?? '').replace(/\D/g, '');
    const ahora = Date.now();
    const yaTiene = appointmentsRef.current
      .filter(a => ESTADOS_POR_ATENDER.includes(a.status))
      .filter(a => new Date(a.startsAt ?? `${a.date}T${a.time}`).getTime() >= ahora - HORAS_ATRAS_CITA_VIGENTE * 3_600_000)
      .filter(a => (data.clientId && a.clientId === data.clientId)
        || (digitos.length >= DIGITOS_MINIMOS_TELEFONO && (a.clientPhone ?? '').replace(/\D/g, '').endsWith(digitos.slice(-DIGITOS_MINIMOS_TELEFONO))))
      .sort((x, y) => new Date(x.startsAt ?? '').getTime() - new Date(y.startsAt ?? '').getTime())[0];

    if (yaTiene) {
      const hoy = new Date().toDateString();
      const nuevaEsHoy = new Date(data.startsAt ?? `${data.date}T${data.time}`).toDateString() === hoy;
      const cuando = cuandoHablado(new Date(yaTiene.startsAt ?? `${yaTiene.date}T${yaTiene.time}`).getTime());
      const r = await preguntar({
        titulo: `${yaTiene.clientName} ya tiene una cita`,
        mensaje: `Tiene ${yaTiene.serviceName} para ${cuando}. ` +
          (nuevaEsHoy ? '¿Se presentó antes? Si es así, se atiende esa misma cita ahora y no se duplica.' : '¿Es la misma cita o una adicional?'),
        opciones: [
          ...(nuevaEsHoy ? [{ id: 'atender', texto: 'Sí, vino antes: atenderla ahora', principal: true }] : []),
          { id: 'nueva', texto: 'Es otra cita: crearla', principal: !nuevaEsHoy },
          { id: 'volver', texto: 'Cancelar' },
        ],
      });
      if (r === 'atender') {
        await cambiarEstadoCita(yaTiene.id, 'attending');
        showToast('En atención', `Se atendió la cita que ya tenía ${yaTiene.clientName.split(' ')[0]}, movida a ahora.`, 'success');
        return;
      }
      if (r !== 'nueva') return;
    }
    await crearCita(data);
  }, [crearCita, cambiarEstadoCita, preguntar]);

  const deleteAppointment = useCallback(async (id: string) => {
    await api.delete(`/appointments/${id}`);
    setAppointments(a => a.filter(x => x.id !== id));
  }, []);

  /* El servidor revisa que la cita siga cabiendo en el horario (del salón y de
     la especialista) y le avisa a la especialista del cambio */
  const moverCita = useCallback(async (id: string, d: { fecha: string; hora: string; staffId?: string; staffName?: string; fueraDeHorario?: boolean }) => {
    const res = await api.patch<any>(`/appointments/${id}`, {
      // Con la zona de quien la mueve: «10:00» sin zona el servidor lo lee en UTC
      startsAt: new Date(`${d.fecha}T${d.hora}:00`).toISOString(),
      ...(d.staffId ? { staffId: d.staffId, staffName: d.staffName } : {}),
      ...(d.fueraDeHorario ? { fueraDeHorario: true } : {}),
    });
    const cita = mapApiAppointment(res);
    setAppointments(a => a.map(x => (x.id === id ? { ...x, ...cita } : x)));
    return cita;
  }, []);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [avisosAtencion, setAvisosAtencion] = useState<AvisoAtencion[]>([]);

  const loadConversations = useCallback(async () => {
    const lista = (await api.get<any[]>('/conversations')).map(mapApiConversation);
    setConversations(c => conservarAnteriores(lista, c));
    return lista;
  }, []);
  /** «Ver mensajes anteriores»: los que van antes del más viejo que ya se ve */
  const cargarAnteriores = useCallback(async (id: string) => {
    const actual = conversationsRef.current.find(c => c.id === id);
    const primero = actual?.messages.find(m => !m.id.startsWith('temp_'));
    if (!actual || !primero) return;
    const r = await api.get<any>(`/conversations/${id}?antes=${encodeURIComponent(primero.id)}`);
    const anteriores: ChatMessage[] = (r.messages ?? []).map(mapApiMensaje);
    setConversations(c => c.map(x => {
      if (x.id !== id) return x;
      const ids = new Set(x.messages.map(m => m.id));
      return { ...x, messages: [...anteriores.filter(m => !ids.has(m.id)), ...x.messages], masAntiguos: !!r.masAntiguos };
    }));
  }, []);
  // Con varias sedes, el panel muestra los canales de UNA (vacía = la principal)
  const sedeBotsRef = useRef('');
  const [sedeBots, setSedeBots] = useState('');
  const loadBots = useCallback(async () => {
    const sede = sedeBotsRef.current;
    setBotConfigs((await api.get<any[]>(`/bots${sede ? `?sede=${encodeURIComponent(sede)}` : ''}`)).map(mapApiBotConfig));
  }, []);
  const elegirSedeBots = useCallback(async (sede: string) => {
    sedeBotsRef.current = sede;
    setSedeBots(sede);
    await loadBots();
  }, [loadBots]);

  /* Abrir un chat lo da por leído, y mientras está abierto lo que llega
     también cuenta como leído. Antes nunca se marcaba y el contador del
     menú solo podía crecer. */
  const marcarLeida = useCallback((id: string) => {
    if (id.startsWith('temp_')) return;
    setConversations(c => c.map(x => x.id === id ? { ...x, unreadCount: 0 } : x));
    api.patch(`/conversations/${id}/read`, {}).catch(() => undefined);
  }, []);
  const noLeidosDelActivo = conversations.find(c => c.id === activeConversationId)?.unreadCount ?? 0;
  useEffect(() => {
    if (!activeConversationId || noLeidosDelActivo === 0) return;
    marcarLeida(activeConversationId);
  }, [activeConversationId, noLeidosDelActivo, marcarLeida]);

  /* El botón del WhatsApp de aviso abre la app en ?chat=<id> o ?cita=<id>.
     Se atiende una sola vez, cuando ya hay sesión y bandeja, y se limpia la
     URL para que recargar no vuelva a saltar al mismo chat. */
  const enlaceAtendido = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || enlaceAtendido.current || !conversations.length) return;
    const q = new URLSearchParams(window.location.search);
    const chat = q.get('chat');
    const cita = q.get('cita');
    if (!chat && !cita) { enlaceAtendido.current = true; return; }
    enlaceAtendido.current = true;
    // La plantilla de "chat necesita atención" se aprobó con ?cita=: si el id es de un chat, se abre el chat
    const idChat = chat ?? (cita && conversations.some(c => c.id === cita) ? cita : null);
    if (idChat) { setActiveConversationId(idChat); navigateTo('chats'); }
    else navigateTo('calendar');
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  }, [isAuthenticated, conversations.length, navigateTo]);

  const descartarAviso = useCallback((id: string) => {
    setAvisosAtencion(a => a.filter(x => x.conversacionId !== id));
  }, []);
  const abrirConversacion = useCallback((id: string) => {
    setActiveConversationId(id);
    setAvisosAtencion(a => a.filter(x => x.conversacionId !== id));
    navigateTo('chats');
  }, [navigateTo]);

  /**
   * La bandeja en vivo. `chat:cambio` es solo una señal (entró o salió algo)
   * y se agrupan las ráfagas: un audio transcrito + la respuesta son varias
   * señales en un segundo. `chat:atencion` trae el id de la conversación que
   * pidió a una persona: se busca en la bandeja recién pedida y se avisa en
   * pantalla, y también al sistema si la app está en segundo plano.
   */
  useEffect(() => {
    if (!isAuthenticated) return;
    let espera: number | undefined;
    const recargar = () => {
      window.clearTimeout(espera);
      espera = window.setTimeout(() => {
        loadConversations().catch(() => undefined);
        loadBots().catch(() => undefined);
      }, RAFAGA_DE_CHAT_MS);
    };
    const quitarCambio = alRecibir('chat:cambio', recargar);
    const quitarAtencion = alRecibir('chat:atencion', async (carga: any) => {
      const id: string | undefined = carga?.motivo ?? undefined;
      if (!id) return;
      const lista = await loadConversations().catch(() => null);
      loadBots().catch(() => undefined);
      const conv = lista?.find(c => c.id === id);
      if (!conv) return;
      const aviso = [...conv.messages].reverse().find(m => m.sender === 'system')?.text ?? 'Necesita atención';
      setAvisosAtencion(a => a.some(x => x.conversacionId === id) ? a : [
        ...a, { tipo: 'chat', conversacionId: id, cliente: conv.clientName, canal: conv.channel, motivo: aviso, en: new Date().toISOString() },
      ]);
      avisarAlSistema(`${conv.clientName} necesita atención`, aviso);
    });
    /* La agenda también en vivo: la asistente agenda sola. Y si agendó sin
       especialista, la dueña tiene que asignarla: aviso fijo en pantalla. */
    let esperaAgenda: number | undefined;
    const recargarAgenda = () => {
      window.clearTimeout(esperaAgenda);
      esperaAgenda = window.setTimeout(() => {
        api.get<any[]>('/appointments').then(l => setAppointments(l.map(mapApiAppointment))).catch(() => undefined);
      }, RAFAGA_DE_CHAT_MS);
    };
    const quitarSala = alRecibir('sala:cambio', recargarAgenda);
    const quitarSinEspecialista = alRecibir('agenda:sin-especialista', async (carga: any) => {
      const citaId: string | undefined = carga?.motivo ?? undefined;
      if (!citaId) return;
      const lista = await api.get<any[]>('/appointments').then(l => l.map(mapApiAppointment)).catch(() => null);
      if (lista) setAppointments(lista);
      const cita = lista?.find(c => c.id === citaId);
      if (!cita) return;
      const cuando = new Date(cita.startsAt ?? `${cita.date}T${cita.time}`)
        .toLocaleString('es', { weekday: 'long', day: 'numeric', hour: 'numeric', hour12: true, minute: '2-digit' });
      const motivo = `${cita.serviceName}, ${cuando}: la agendó la asistente y no hay especialista libre o asignado para ese servicio.`;
      setAvisosAtencion(a => a.some(x => x.conversacionId === citaId) ? a : [
        ...a, { tipo: 'cita', conversacionId: citaId, cliente: cita.clientName, canal: cita.channel, motivo, en: new Date().toISOString() },
      ]);
      avisarAlSistema(`Cita sin especialista: ${cita.clientName}`, motivo);
    });
    /* Agendó sola y quedó todo asignado: buena noticia, va en un aviso que se
       va solo (no fijo) y al sistema si la app está en segundo plano. */
    const quitarCitaLalan = alRecibir('agenda:cita-lalan', async (carga: any) => {
      const citaId: string | undefined = carga?.motivo ?? undefined;
      if (!citaId) return;
      const lista = await api.get<any[]>('/appointments').then(l => l.map(mapApiAppointment)).catch(() => null);
      if (lista) setAppointments(lista);
      const cita = lista?.find(c => c.id === citaId);
      if (!cita) return;
      const cuando = new Date(cita.startsAt ?? `${cita.date}T${cita.time}`)
        .toLocaleString('es', { weekday: 'long', day: 'numeric', hour: 'numeric', hour12: true, minute: '2-digit' });
      const titulo = `${settingsRef.current.aiAgentName || 'Lalan'} agendó a ${cita.clientName}`;
      const detalle = `${cita.serviceName}, ${cuando}`;
      showToast(titulo, detalle, 'success');
      avisarAlSistema(titulo, detalle);
    });
    const quitarConexion = alConectar(recargar);
    // Red de seguridad por si el socket se cae sin avisar
    const intervalo = window.setInterval(recargar, RED_DE_SEGURIDAD_CHAT_MS);
    return () => {
      quitarSala(); quitarSinEspecialista(); quitarCitaLalan(); window.clearTimeout(esperaAgenda);
      quitarCambio(); quitarAtencion(); quitarConexion();
      window.clearTimeout(espera); window.clearInterval(intervalo);
    };
  }, [isAuthenticated, loadConversations, loadBots]);
  const toggleChatAiStatus = useCallback(async (conversationId: string, enableAi: boolean) => {
    await api.patch(`/conversations/${conversationId}/ai`, { enableAi });
    setConversations(c => c.map(x => x.id === conversationId
      ? { ...x, status: enableAi ? 'ai_active' as const : 'manual_control' as const, ...(enableAi ? { laEmpezoElNegocio: null } : {}) } : x));
  }, []);
  const sendMessageToConversation = useCallback(async (conversationId: string, text: string, sender: 'client' | 'agent' | 'bot' = 'agent') => {
    const res = await api.post<any>(`/conversations/${conversationId}/messages`, { text, sender });
    const msg: ChatMessage = {
      id: res.id, sender, text, timestamp: res.createdAt, isAiGenerated: res.isAiGenerated,
      deliveryStatus: res.deliveryStatus ?? null, failureReason: res.failureReason ?? null,
    };
    if (res.deliveryStatus === 'fallido') showToast('No se envió', res.failureReason ?? 'Meta no aceptó el mensaje.', 'warning');
    setConversations(c => c.map(x => x.id === conversationId
      ? {
          ...x, messages: [...x.messages, msg], lastMessage: text, lastMessageAt: res.createdAt,
          lastMessageTime: new Date().toLocaleTimeString('es', { hour: 'numeric', hour12: true, minute: '2-digit' }),
          // Escribió una persona: la asistente se calla en este chat (igual que en el backend)
          status: sender === 'agent' && x.status === 'ai_active' ? 'manual_control' as const : x.status,
        }
      : x));
  }, []);
  const startChatWithClient = useCallback((client: Client) => {
    const existing = conversations.find(c => c.clientId === client.id);
    if (existing) { setActiveConversationId(existing.id); navigateTo('chats'); return; }
    const temp: Conversation = {
      id: `temp_${Date.now()}`, clientId: client.id, clientName: client.name,
      clientAvatar: client.avatar, clientPhone: client.phone,
      channel: client.preferredChannel, status: 'ai_active',
      lastMessage: '', lastMessageTime: '', unreadCount: 0, messages: [],
    };
    setConversations(c => [temp, ...c]);
    setActiveConversationId(temp.id);
    navigateTo('chats');
  }, [conversations, navigateTo]);

  /** El PATCH va a la fila que se ve (la de su sede), no a la primera del canal */
  const urlDelCanal = useCallback((channelId: CommunicationChannel) => {
    const fila = botConfigs.find(x => x.id === channelId);
    return `/bots/${channelId}${fila?.locationId ? `?sede=${encodeURIComponent(fila.locationId)}` : ''}`;
  }, [botConfigs]);
  const toggleBotChannel = useCallback(async (channelId: CommunicationChannel, enabled: boolean) => {
    await api.patch(urlDelCanal(channelId), { enabled });
    setBotConfigs(b => b.map(x => x.id === channelId ? { ...x, enabled } : x));
  }, [urlDelCanal]);
  const updateBotMessage = useCallback(async (channelId: CommunicationChannel, field: 'welcomeMessage' | 'offHoursMessage' | 'channelIdentifier', text: string) => {
    await api.patch(urlDelCanal(channelId), { [field]: text });
    setBotConfigs(b => b.map(x => x.id === channelId ? { ...x, [field]: text } : x));
  }, [urlDelCanal]);
  const ponerTodasLasSedes = useCallback(async (channelId: CommunicationChannel, todasLasSedes: boolean) => {
    await api.patch(urlDelCanal(channelId), { todasLasSedes });
    setBotConfigs(b => b.map(x => x.id === channelId ? { ...x, todasLasSedes } : x));
  }, [urlDelCanal]);
  const ponerListas = useCallback(async (channelId: CommunicationChannel, usarListas: boolean) => {
    await api.patch(urlDelCanal(channelId), { usarListas });
    setBotConfigs(b => b.map(x => x.id === channelId ? { ...x, usarListas } : x));
  }, [urlDelCanal]);

  /**
   * Guarda los parámetros del salón.
   *
   * Se pinta primero y se manda después: el formulario tiene que responder
   * al instante. Si el servidor lo rechaza se revierte — dejarlo pintado
   * como guardado cuando no lo está es exactamente el fallo que esto viene
   * a arreglar.
   */
  const updateSettings = useCallback((newSettings: Partial<SalonBusinessSettings>) => {
    let anteriores: SalonBusinessSettings | null = null;
    setSettings(s => { anteriores = s; return { ...s, ...newSettings }; });

    return api.patch<any>('/salon/sede', newSettings).catch((e: any) => {
      if (anteriores) setSettings(anteriores);
      showToast(
        'No se pudo guardar',
        e?.message ?? 'Revisa la conexión e inténtalo de nuevo.',
        'warning',
      );
      return null;
    });
  }, []);

  const addSystemLog = useCallback((log: Omit<SystemLog, 'id' | 'timestamp'>) => {
    const entry: SystemLog = { ...log, id: `log_${Date.now()}`, timestamp: new Date().toISOString() };
    setSystemLogs(l => [entry, ...l.slice(0, 199)]);
  }, []);

  const [toast, setToast] = useState<ToastInfo | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((title: string, message: string, type: ToastInfo['type'] = 'info') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: `toast_${Date.now()}`, title, message, type });
    toastTimer.current = setTimeout(() => setToast(null), 3800);
  }, []);
  const dismissToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const [showSplash, setShowSplash] = useState(() => {
    /* Una vez por sesión: al recargar (por ejemplo, al actualizarse la app)
       no se repite. La pantalla negra de index.html ya cubre el arranque. */
    try {
      if (localStorage.getItem('skipSplash') === 'true' || sessionStorage.getItem('splashVisto') === '1') return false;
      sessionStorage.setItem('splashVisto', '1');
      return true;
    } catch { return true; }
  });
  useEffect(() => {
    if (!showSplash) return; // already hidden (skip mode)
    const t = setTimeout(() => setShowSplash(false), 1200);
    return () => clearTimeout(t);
  }, [showSplash]);
  const triggerSplash = () => setShowSplash(true);
  const closeSplash = () => setShowSplash(false);
  const [isPhoneFrame, setIsPhoneFrame] = useState(false);

  // ── YouTube global player state ──────────────────────────────
  // Vive aquí (no en LoungePlayerScreen) para que el iframe no se
  // desmonte al navegar a otra pantalla.
  const [youtubeEmbed, setYoutubeEmbed] = useState<string | null>(null);

  // Registro de anclajes por prioridad. Cada zona que puede alojar el video se
  // registra con su clave; el player usa la de mayor prioridad disponible.
  const [ytAnchors, setYtAnchors] = useState<{ lounge: HTMLElement | null; dock: HTMLElement | null }>({
    lounge: null, dock: null,
  });
  const setYtLoungeAnchor = useCallback((el: HTMLElement | null) => {
    setYtAnchors(a => (a.lounge === el ? a : { ...a, lounge: el }));
  }, []);
  const setYtDockAnchor = useCallback((el: HTMLElement | null) => {
    setYtAnchors(a => (a.dock === el ? a : { ...a, dock: el }));
  }, []);
  const ytAnchorKey: 'lounge' | 'dock' | null =
    ytAnchors.lounge ? 'lounge' : ytAnchors.dock ? 'dock' : null;
  const youtubeAnchorEl = ytAnchors.lounge ?? ytAnchors.dock ?? null;


  // Portada vs video en la tarjeta del Reproductor
  const [ytShowVideo, setYtShowVideo] = useState(true);

  // Cola compartida: bloques por fuente + cómo repartirlos
  const [ytBlocks, setYtBlocks] = useState<YtClientBlock[]>([]);
  const [ytMixMode, setYtMixMode] = useState<YtMixMode>('fair');

  // ── Listas de reproducción ────────────────────────────────────────
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylistIds, setSelectedPlaylistIds] = useState<string[]>([]);

  const loadPlaylists = useCallback(async () => {
    try {
      const data = await api.get<Playlist[]>('/playlists');
      setPlaylists(data ?? []);
    } catch { /* la función es opcional; no rompemos el Lounge */ }
  }, []);

  const togglePlaylistSelected = useCallback((id: string) => {
    setSelectedPlaylistIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }, []);

  const createPlaylist = useCallback(async (
    name: string,
    clientId?: string | null,
  ): Promise<Playlist | null> => {
    try {
      const pl = await api.post<Playlist>('/playlists', { name, clientId: clientId ?? null });
      setPlaylists(prev => [...prev, pl]);
      return pl;
    } catch { return null; }
  }, []);

  const deletePlaylist = useCallback(async (id: string) => {
    try {
      await api.delete(`/playlists/${id}`);
      setPlaylists(prev => prev.filter(p => p.id !== id));
      setSelectedPlaylistIds(prev => prev.filter(x => x !== id));
    } catch { /* noop */ }
  }, []);

  /** Guarda una canción en una lista (la que suena, normalmente) */
  const addTrackToPlaylist = useCallback(async (playlistId: string, track: YtTrack) => {
    try {
      const res = await api.post<{ duplicated: boolean; playlist: Playlist }>(
        `/playlists/${playlistId}/tracks`,
        {
          videoId: track.videoId,
          title: track.title,
          channel: track.channel,
          thumbnail: track.thumbnail,
          durationSeconds: track.durationSeconds,
        },
      );
      if (res?.playlist) {
        setPlaylists(prev => prev.map(p => (p.id === res.playlist.id ? res.playlist : p)));
      }
      return res;
    } catch { return null; }
  }, []);

  /** Guarda varias canciones de golpe (las marcadas en la cola) */
  const addTracksToPlaylist = useCallback(async (playlistId: string, tracks: YtTrack[]) => {
    try {
      const res = await api.post<{ added: number; skipped: number; playlist: Playlist }>(
        `/playlists/${playlistId}/tracks/bulk`,
        {
          tracks: tracks.map(t => ({
            videoId: t.videoId,
            title: t.title,
            channel: t.channel,
            thumbnail: t.thumbnail,
            durationSeconds: t.durationSeconds,
          })),
        },
      );
      if (res?.playlist) {
        setPlaylists(prev => prev.map(p => (p.id === res.playlist.id ? res.playlist : p)));
      }
      return res;
    } catch { return null; }
  }, []);

  /** Renombrar la lista (o cambiar si es fija) */
  const updatePlaylist = useCallback(async (
    playlistId: string,
    dto: { name?: string; pinned?: boolean },
  ) => {
    try {
      const pl = await api.patch<Playlist>(`/playlists/${playlistId}`, dto);
      if (pl?.id) setPlaylists(prev => prev.map(p => (p.id === pl.id ? pl : p)));
      return pl;
    } catch { return null; }
  }, []);

  /** Guardar el nuevo orden de las canciones */
  const reorderPlaylistTracks = useCallback(async (playlistId: string, videoIds: string[]) => {
    // Optimista: movemos en pantalla al instante y luego confirmamos
    setPlaylists(prev => prev.map(p => {
      if (p.id !== playlistId) return p;
      const byId = new Map(p.tracks.map(t => [t.videoId, t]));
      const tracks = videoIds.map(v => byId.get(v)).filter(Boolean) as Playlist['tracks'];
      return { ...p, tracks };
    }));
    try {
      const pl = await api.patch<Playlist>(`/playlists/${playlistId}/tracks/order`, { videoIds });
      if (pl?.id) setPlaylists(prev => prev.map(p => (p.id === pl.id ? pl : p)));
    } catch { /* si falla, la próxima carga trae el orden real */ }
  }, []);

  const removeTrackFromPlaylist = useCallback(async (playlistId: string, videoId: string) => {
    try {
      const res = await api.delete<{ playlist: Playlist }>(`/playlists/${playlistId}/tracks/${videoId}`);
      if (res?.playlist) {
        setPlaylists(prev => prev.map(p => (p.id === res.playlist.id ? res.playlist : p)));
      }
    } catch { /* noop */ }
  }, []);

  // Instancia del YT.Player, creada por <GlobalYouTubePlayer />
  const ytPlayerRef = useRef<any>(null);

  /** Pantalla completa nativa sobre el propio iframe del player */
  const ytFullscreen = useCallback(() => {
    try {
      const iframe: any = ytPlayerRef.current?.getIframe?.();
      if (!iframe) return;
      (iframe.requestFullscreen ?? iframe.webkitRequestFullscreen)?.call(iframe);
    } catch { /* el navegador puede negarlo; no es crítico */ }
  }, []);
  const [ytQueue, setYtQueueState] = useState<YtTrack[]>([]);
  const [ytOrder, setYtOrder] = useState<number[]>([]);
  const [ytIndex, setYtIndex] = useState(0);
  const [ytPlaying, setYtPlaying] = useState(false);
  const [ytShuffle, setYtShuffle] = useState(false);
  // 'all' por defecto: el salón suena todo el día sin intervención
  const [ytRepeatMode, setYtRepeatMode] = useState<'off' | 'all' | 'one'>('all');
  const [ytMuted, setYtMuted] = useState(false);
  const [ytVolume, setYtVolumeState] = useState(80);
  const [ytDuration, setYtDuration] = useState(0);
  const [ytReady, setYtReady] = useState(false);

  /**
   * Baraja dejando `first` en la cabeza, para no cortar lo que ya suena.
   *
   * `prioridad` son posiciones que NO se barajan: van justo detrás de `first`,
   * en su orden. Es para las peticiones de las clientas: con el aleatorio
   * encendido, "pedida" tiene que seguir significando "la siguiente".
   */
  const shuffledOrder = useCallback((first: number, n: number, prioridad: number[] = []) => {
    const prio = prioridad.filter(i => i !== first).sort((a, b) => a - b);
    const enPrio = new Set(prio);
    const rest = Array.from({ length: n }, (_, i) => i).filter(i => i !== first && !enPrio.has(i));
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return n ? [first, ...prio, ...rest] : [];
  }, []);

  // Espejo de la cola para poder compararla sin recrear el callback
  const ytQueueRef = useRef<YtTrack[]>([]);
  useEffect(() => { ytQueueRef.current = ytQueue; }, [ytQueue]);

  /**
   * Carga una cola nueva. Si es exactamente la misma que ya suena, NO toca
   * nada: al volver al Lounge la pantalla vuelve a pedir la cola de la clienta
   * y sin esta guarda reiniciaba el índice a 0, cortando la canción en curso
   * para empezar otra vez por la primera.
   */
  const ytIndexRef = useRef(0);
  useEffect(() => { ytIndexRef.current = ytIndex; }, [ytIndex]);

  // Espejo del aleatorio: setYtQueue no puede depender de ytShuffle sin
  // recrearse en cada toggle (y el efecto que rearma la cola lo tiene como
  // dependencia, así que volvería a mezclar solo por encender el aleatorio).
  const ytShuffleRef = useRef(false);
  useEffect(() => { ytShuffleRef.current = ytShuffle; }, [ytShuffle]);

  const setYtQueue = useCallback((tracks: YtTrack[], opts?: { keepCurrent?: boolean }) => {
    const prev = ytQueueRef.current;
    const same =
      prev.length === tracks.length &&
      prev.every((t, i) => t.videoId === tracks[i]?.videoId);
    if (same) return;

    // Al cambiar el modo de mezcla la cola se reordena, pero lo que suena
    // ahora no debe cortarse: lo buscamos en la lista nueva y seguimos ahí.
    let nextIndex = 0;
    if (opts?.keepCurrent) {
      const playing = prev[ytIndexRef.current]?.videoId;
      const found = playing ? tracks.findIndex(t => t.videoId === playing) : -1;
      if (found >= 0) nextIndex = found;
    }

    ytQueueRef.current = tracks;
    setYtQueueState(tracks);
    // Reordenar la cola (cambiar el modo de mezcla, entrar otra clienta) NO
    // debe apagar el aleatorio: antes se ponía en false y la lista se
    // reorganizaba de golpe, sin animación y con el botón apagándose solo.
    // Si estaba encendido, se baraja la cola nueva dejando en cabeza lo que
    // ya suena.
    setYtOrder(
      ytShuffleRef.current && tracks.length > 1
        ? shuffledOrder(nextIndex, tracks.length, indicesDePeticiones(tracks))
        : tracks.map((_, i) => i),
    );
    setYtIndex(nextIndex);
  }, [shuffledOrder]);

  /**
   * ¿La música la está poniendo OTRO aparato?
   *
   * Si la respuesta es sí, los controles de esta pantalla dejan de tocar el
   * reproductor local y pasan a mandarle la orden al que suena. Se decide
   * aquí, en un solo sitio, y no en cada botón del Lounge: repartirlo por la
   * pantalla garantizaba que alguno se quedara controlando el silencio de
   * este aparato —que es justo lo que pasaba al tocar una canción de la
   * lista: adelante y atrás viajaban, y el clic en la lista no—.
   */
  const mandoRemoto = () => {
    const s = estadoMusica();
    return !!s.anfitrion && !soyElAnfitrion();
  };

  /**
   * Nada de música antes de saber si hay un televisor sonando.
   *
   * Al abrir la app tarda medio segundo en llegar la respuesta del servidor,
   * y ese es justo el medio segundo en el que alguien pulsa play: sonaba en
   * el teléfono y un instante después se callaba y la lista volvía a empezar
   * en el televisor. `cuandoSepamos` retiene la acción hasta que la respuesta
   * llega —un parpadeo— y entonces la manda adonde toca.
   */
  const conMando = (accion: () => void) => {
    /* Cualquier botón del reproductor vale como el gesto que hace falta para
       publicar los controles en la pantalla de bloqueo del teléfono. Antes
       ese gesto solo lo daban los botones del mando, que ya no existen: el
       reproductor grande es ahora el único mando. */
    if (mandoRemoto()) { try { encenderMandoSistema(); } catch { /* noop */ } }
    cuandoSepamos(accion);
  };

  /**
   * Seguir a la canción que suena en el salón.
   *
   * Cuando el altavoz es otro aparato, ESTE reproductor está pausado y su
   * índice se queda donde estaba: el reproductor grande, la lista y el mini
   * reproductor seguían enseñando la primera canción mientras el televisor
   * iba por la quinta. No es solo feo — es información falsa sobre lo que
   * está oyendo la clienta.
   *
   * Se busca por videoId y no por índice: la cola del salón y la de este
   * teléfono pueden estar barajadas distinto, y el identificador del vídeo
   * es lo único que significa lo mismo en los dos sitios.
   */
  const musicaDelSalon = useMusicaSala();
  const videoRemoto = musicaDelSalon.sala.pista?.videoId ?? null;
  useEffect(() => {
    if (!musicaDelSalon.hayAnfitrion || musicaDelSalon.soyAnfitrion) return;
    if (!videoRemoto) return;
    const i = ytQueue.findIndex((t: any) => t.videoId === videoRemoto);
    if (i >= 0 && i !== ytIndexRef.current) setYtIndex(i);
  }, [videoRemoto, musicaDelSalon.hayAnfitrion, musicaDelSalon.soyAnfitrion, ytQueue]);

  const ytPlayIndex = useCallback((i: number) => {
    conMando(() => {
      if (mandoRemoto()) { ordenar('pista', i); return; }
      setYtIndex(i);
    });
  }, []);

  const ytToggle = useCallback(() => {
    conMando(() => {
      if (mandoRemoto()) {
        ordenar(estadoMusica().sonando ? 'pause' : 'play');
        return;
      }
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        if (ytPlaying) p.pauseVideo();
        else p.playVideo();
      } catch { /* el player aún no está listo */ }
    });
  }, [ytPlaying]);

  /** Avanza siguiendo ytOrder. Al terminar la vuelta, si hay aleatorio,
   *  se baraja de nuevo para que la próxima pasada tenga otro orden. */
  const ytNext = useCallback(() => {
    if (mandoRemoto()) { ordenar('next'); return; }
    const n = ytQueue.length;
    if (!n) return;
    const order = ytOrder.length === n ? ytOrder : Array.from({ length: n }, (_, i) => i);
    const pos = order.indexOf(ytIndex);
    const nextPos = pos + 1;

    if (nextPos < order.length) { setYtIndex(order[nextPos]); return; }

    if (ytRepeatMode === 'off') return; // fin de la cola, se queda quieto
    if (ytShuffle && n > 1) {
      const reshuffled = shuffledOrder(order[0], n);
      setYtOrder(reshuffled);
      setYtIndex(reshuffled[0]);
    } else {
      setYtIndex(order[0]);
    }
  }, [ytQueue.length, ytOrder, ytIndex, ytRepeatMode, ytShuffle, shuffledOrder]);

  /** Fin natural de una canción: 'one' la repite, el resto avanza */
  const ytOnEnded = useCallback(() => {
    if (ytRepeatMode === 'one') {
      try {
        ytPlayerRef.current?.seekTo(0, true);
        ytPlayerRef.current?.playVideo();
      } catch { /* noop */ }
      return;
    }
    ytNext();
  }, [ytRepeatMode, ytNext]);

  const ytPrev = useCallback(() => {
    if (mandoRemoto()) { ordenar('prev'); return; }
    const n = ytQueue.length;
    if (!n) return;
    // Igual que Spotify: si ya avanzó bastante, reinicia la canción
    const p = ytPlayerRef.current;
    try {
      if (p?.getCurrentTime && p.getCurrentTime() > 3) { p.seekTo(0, true); return; }
    } catch { /* noop */ }

    const order = ytOrder.length === n ? ytOrder : Array.from({ length: n }, (_, i) => i);
    const pos = order.indexOf(ytIndex);
    const prevPos = pos - 1;
    if (prevPos >= 0) { setYtIndex(order[prevPos]); return; }
    if (ytRepeatMode !== 'off') setYtIndex(order[order.length - 1]);
  }, [ytQueue.length, ytOrder, ytIndex, ytRepeatMode]);

  const ytSeek = useCallback((sec: number) => {
    if (mandoRemoto()) { ordenar('seek', sec); return; }
    try { ytPlayerRef.current?.seekTo(sec, true); } catch { /* noop */ }
    ponerSegundoMusica(sec);
  }, []);

  const ytSetVolume = useCallback((v: number) => {
    if (mandoRemoto()) { ordenar('volumen', v); return; }
    setYtVolumeState(v);
    try {
      ytPlayerRef.current?.setVolume(v);
      if (v > 0) { ytPlayerRef.current?.unMute?.(); setYtMuted(false); }
    } catch { /* noop */ }
  }, []);

  const ytToggleMute = useCallback(() => {
    setYtMuted(m => {
      try {
        if (m) ytPlayerRef.current?.unMute?.();
        else ytPlayerRef.current?.mute?.();
      } catch { /* noop */ }
      return !m;
    });
  }, []);

  /** Al activarlo baraja de una vez y redibuja la lista; al apagarlo la
   *  devuelve al orden natural. En ambos casos lo que suena no se corta. */
  /* La cola de FONDO, la de las clientas presentes. Va memoizada aparte: el
     modo 'random' baraja cada vez que se llama, y si se recalculara con cada
     petición que llega, todo el orden cambiaría por una canción pedida. */
  const baseQueue = useMemo(
    // OJO: sin el caso vacío, quitar la última clienta o lista dejaba la cola
    // anterior sonando para siempre — no había forma de "apagar" la música.
    () => (ytBlocks.length ? mixClientQueues(ytBlocks, ytMixMode) : []),
    [ytBlocks, ytMixMode],
  );

  // ── Canciones pedidas por las clientas ───────────────────────────────
  const [peticiones, setPeticiones] = useState<PeticionCancion[]>([]);

  const loadPeticiones = useCallback(async () => {
    try {
      const r = await api.get<{ items: PeticionCancion[] }>('/lounge/requests/queue');
      setPeticiones(Array.isArray(r?.items) ? r.items : []);
    } catch { /* sin peticiones la cola sigue siendo la de siempre */ }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) { setPeticiones([]); return; }
    void loadPeticiones();
    // Aviso en vivo: llegó una, sonó, la quitaron, o se reconectó el socket
    const quitarAviso = alRecibir('musica:peticiones', () => { void loadPeticiones(); });
    const quitarConexion = alConectar(() => { void loadPeticiones(); });
    // Red de seguridad por si el socket se cae sin avisar
    const id = window.setInterval(() => { void loadPeticiones(); }, 60_000);
    return () => { quitarAviso(); quitarConexion(); window.clearInterval(id); };
  }, [isAuthenticated, loadPeticiones]);

  const quitarPeticion = useCallback(async (id: string) => {
    try {
      await api.delete(`/lounge/requests/${id}`);
      await loadPeticiones();
    } catch (e: any) {
      showToast('No se pudo quitar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      void loadPeticiones();
    }
  }, [loadPeticiones, showToast]);

  /**
   * La última canción NORMAL de la cola que sonó: el punto donde se
   * reanuda la cola de fondo cuando terminan las peticiones.
   */
  const [ancla, setAncla] = useState<string | null>(null);
  useEffect(() => {
    const t = ytQueue[ytIndex];
    if (t && !t.peticionId) setAncla(t.videoId);
  }, [ytQueue, ytIndex]);

  /**
   * Rearma la cola: la de fondo más las peticiones, detrás de lo que suena.
   * `keepCurrent` evita que reordenar corte la canción que está sonando.
   */
  useEffect(() => {
    const actual = ytQueueRef.current[ytIndexRef.current];
    // Si suena en otro aparato, la petición actual se sabe por lo que él publica
    const remota = mandoRemoto() ? (estadoMusica().pista?.peticionId ?? null) : null;
    setYtQueue(
      componerCola(baseQueue, peticiones, ancla, actual?.peticionId ?? remota),
      { keepCurrent: true },
    );
  }, [baseQueue, peticiones, ancla, setYtQueue]);

  const toggleYtShuffle = useCallback(() => {
    const n = ytQueue.length;
    setYtShuffle(s => {
      const on = !s;
      setYtOrder(on
        ? shuffledOrder(ytIndex, n, indicesDePeticiones(ytQueue))
        : Array.from({ length: n }, (_, i) => i));
      return on;
    });
  }, [ytQueue, ytIndex, shuffledOrder]);

  // off → toda la lista → una sola → off
  const cycleYtRepeat = useCallback(() => {
    setYtRepeatMode(m => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlayingLounge, setIsPlayingLounge] = useState(false);
  // Varias clientas pueden compartir el salón: la primera es la del sillón.
  const [loungeClients, setLoungeClients] = useState<Client[]>([]);
  const activeLoungeClient = loungeClients[0] ?? null;
  const setActiveLoungeClient = useCallback((c: Client | null) => {
    setLoungeClients(c ? [c] : []);
  }, []);
  /**
   * LLEGADAS. Al marcar una cita "en atención" (o darle turno), el backend
   * ya puso a la clienta al frente del Lounge con su música y sacó a las que
   * no están. Aquí se trae ese estado y se muestra la bienvenida a quien la
   * recibe: qué toma, qué escucha, alergias, y lo del menú para servirle.
   */
  const [bienvenida, setBienvenida] = useState<Bienvenida | null>(null);
  const cerrarBienvenida = useCallback(() => setBienvenida(null), []);
  useEffect(() => {
    if (!isAuthenticated) return;
    return alRecibir('lounge:llegada', async (carga: any) => {
      const llegoId: string | null = carga?.motivo ?? null;
      try {
        const st = await api.get<{ clientIds: string[]; blocks: YtClientBlock[]; mixMode: YtMixMode }>(conSedeLocal('/lounge/state'));
        // Pueden no estar en la página de clientas cargada: se piden las que falten
        const conocidas = new Map(clientsRef.current.map(c => [c.id, c]));
        const lista = await Promise.all((st.clientIds ?? []).map(async id =>
          conocidas.get(id) ?? await api.get<any>(`/clients/${id}`).then(mapApiClient).catch(() => null)));
        setLoungeClients(lista.filter(Boolean) as Client[]);
        setYtBlocks(st.blocks ?? []);
        if (st.mixMode) setYtMixMode(st.mixMode);
      } catch { /* el Lounge se pone al día en la próxima recarga */ }
      if (!llegoId) return;
      try {
        const b = await api.get<Bienvenida | null>(conSedeLocal(`/lounge/bienvenida/${llegoId}`));
        if (b) {
          setBienvenida(b);
          avisarAlSistema(`Llegó ${b.nombre}`, b.bebidas.length ? `Le gusta: ${b.bebidas.join(', ')}` : 'Dale la bienvenida');
        }
      } catch { /* sin bienvenida, pero el Lounge ya está listo */ }
    });
  }, [isAuthenticated, setYtBlocks]);

  const toggleLoungeClient = useCallback((c: Client) => {
    setLoungeClients(prev =>
      prev.some(x => x.id === c.id) ? prev.filter(x => x.id !== c.id) : [...prev, c],
    );
  }, []);
  // ── Bitácora del salón ───────────────────────────────────────────────
  // Antes esto era un useState que se perdía al recargar. Ahora vive en
  // lounge_events y sobrevive a la recarga, al cambio de dispositivo y al
  // cierre del día.
  const [loungeEvents, setLoungeEvents] = useState<LoungeEvent[]>([]);
  const [loungeEventsLoading, setLoungeEventsLoading] = useState(false);
  const [loungeEventsHasMore, setLoungeEventsHasMore] = useState(false);
  const loungeCursorRef = useRef<string | null>(null);
  const currentTrack = loungeTracks[currentTrackIndex] ?? FALLBACK_TRACK;

  const playTrack = useCallback((indexOrId?: number | string) => {
    if (indexOrId === undefined) { setIsPlayingLounge(true); loungeAudio.play(); return; }
    if (typeof indexOrId === 'number') setCurrentTrackIndex(indexOrId);
    else { const i = loungeTracks.findIndex(t => t.id === indexOrId); if (i >= 0) setCurrentTrackIndex(i); }
    setIsPlayingLounge(true); loungeAudio.play();
  }, [loungeTracks]);
  const togglePlayLounge = useCallback(() => {
    setIsPlayingLounge(p => {
      try {
        if (p) loungeAudio.pause();
        else loungeAudio.play();
      } catch (e) {
        console.error('Lounge audio error:', e);
      }
      return !p;
    });
  }, []);
  const nextLoungeTrack = useCallback(() => setCurrentTrackIndex(i => (i + 1) % loungeTracks.length), [loungeTracks.length]);
  const prevLoungeTrack = useCallback(() => setCurrentTrackIndex(i => (i - 1 + loungeTracks.length) % loungeTracks.length), [loungeTracks.length]);

  const addTrackToLounge = useCallback(async (track: Omit<LoungeTrack, 'id'>) => {
    const res = await api.post<any>('/lounge/tracks', track);
    setLoungeTracks(t => [...t.filter(x => x.id !== 'fallback'), mapApiTrack(res)]);
  }, []);
  const removeLoungeTrack = useCallback(async (id: string) => {
    await api.delete(`/lounge/tracks/${id}`);
    setLoungeTracks(t => { const next = t.filter(x => x.id !== id); return next.length > 0 ? next : [FALLBACK_TRACK]; });
  }, []);
  const loadLoungeEvents = useCallback(async (opts?: {
    clientId?: string; range?: 'today' | 'all'; append?: boolean;
  }) => {
    const append = opts?.append === true;
    setLoungeEventsLoading(true);
    try {
      const params = new URLSearchParams();
      if (opts?.clientId) params.set('clientId', opts.clientId);
      if (opts?.range) params.set('range', opts.range);
      params.set('limit', '50');
      if (sedeLocal()) params.set('sede', sedeLocal());
      // Solo paginamos hacia atrás en el histórico; "hoy" cabe en una página
      if (append && loungeCursorRef.current && opts?.range !== 'today') {
        params.set('before', loungeCursorRef.current);
      }
      const res = await api.get<{ items: LoungeEvent[]; hasMore: boolean; nextCursor: string | null }>(
        `/lounge/events?${params.toString()}`,
      );
      const items = res?.items ?? [];
      loungeCursorRef.current = res?.nextCursor ?? null;
      setLoungeEventsHasMore(!!res?.hasMore);
      setLoungeEvents(prev => (append ? [...prev, ...items] : items));
    } catch {
      if (!append) { setLoungeEvents([]); setLoungeEventsHasMore(false); }
    } finally {
      setLoungeEventsLoading(false);
    }
  }, []);

  const recordLoungeEvent = useCallback(async (
    dto: Partial<LoungeEvent> & { kind: LoungeEvent['kind']; label: string },
  ) => {
    // Optimista: la fila aparece de inmediato aunque la red tarde
    const provisional: LoungeEvent = {
      id: `tmp_${Date.now()}`,
      createdAt: new Date().toISOString(),
      ...dto,
    } as LoungeEvent;
    setLoungeEvents(h => [provisional, ...h]);
    try {
      const guardado = await api.post<LoungeEvent>(conSedeLocal('/lounge/events'), dto);
      if (guardado?.id) {
        setLoungeEvents(h => h.map(e => (e.id === provisional.id ? guardado : e)));
      }
    } catch {
      // Si no se pudo guardar, quitamos la fila fantasma en vez de mentir
      setLoungeEvents(h => h.filter(e => e.id !== provisional.id));
    }
  }, []);

  /**
   * El reproductor confirmó en caliente que este vídeo no suena (embed
   * rechazado, borrado, etc.). No bloquea nada localmente: solo avisa al
   * backend para que lo saque del pozo de esa clienta. Sin `clientId` no
   * hay de dónde quitarlo (viene de una lista fija, no de un gusto) así
   * que no se manda nada.
   */
  /**
   * Los vídeos que este aparato ya vio fallar.
   *
   * Vive en localStorage y no en el servidor a propósito: el backend ya se
   * encarga de que no vuelvan a salir en colas NUEVAS, pero la cola que ya
   * está en pantalla sigue teniéndolos, y al recargar vuelve igual. Esto es
   * solo para poder pintarlos como lo que son —canciones muertas— y que
   * nadie las toque esperando que suenen.
   */
  const [ytRotos, setYtRotos] = useState<string[]>(() => {
    try {
      const crudo = localStorage.getItem('lalan.pistasRotas');
      const lista = crudo ? JSON.parse(crudo) : [];
      return Array.isArray(lista) ? lista.filter((x: any) => typeof x === 'string') : [];
    } catch { return []; }
  });

  const marcarPistaRota = useCallback((videoId: string) => {
    if (!videoId) return;
    setYtRotos(prev => {
      if (prev.includes(videoId)) return prev;
      // Con tope: es una ayuda visual, no un archivo histórico
      const siguiente = [...prev, videoId].slice(-400);
      try { localStorage.setItem('lalan.pistasRotas', JSON.stringify(siguiente)); } catch { /* noop */ }
      return siguiente;
    });
  }, []);

  const reportBrokenTrack = useCallback((track: YtTrack) => {
    if (!track?.videoId || !track?.clientId) return;
    void api.post('/lounge/youtube/broken', {
      clientId: track.clientId,
      videoId: track.videoId,
    }).catch(() => { /* best-effort: si falla, se reintentará en otro fallo */ });
  }, []);

// ── Consumo de la cita (POS) ─────────────────────────────────────────
  // Un solo ticket por clienta: el manicure, el café de cortesía y el trago
  // de whisky van a la misma cuenta. La cortesía es una línea en 0, no otra
  // tabla — así "servir" y "vender" son el mismo gesto con distinto precio.
  const [activeSale, setActiveSale] = useState<Sale | null>(null);
  const [saleBusy, setSaleBusy] = useState(false);

  const openSale = useCallback(async (opts?: {
    clientId?: string | null; appointmentId?: string | null;
  }): Promise<Sale | null> => {
    setSaleBusy(true);
    try {
      // El backend es idempotente: si ya había un ticket abierto lo devuelve
      const venta = await api.post<Sale>('/sales/open', {
        clientId: opts?.clientId ?? null,
        appointmentId: opts?.appointmentId ?? null,
        // Sin cita, la comanda es del local donde está este aparato (su inventario)
        ...(!opts?.appointmentId && sedeLocal() ? { locationId: sedeLocal() } : {}),
      });
      setActiveSale(venta);
      return venta;
    } catch {
      showToast('No se pudo abrir el consumo', 'Revisa la conexión.', 'warning');
      return null;
    } finally {
      setSaleBusy(false);
    }
  }, []);

  const addSaleItem = useCallback(async (dto: {
    kind: 'service' | 'product' | 'courtesy';
    productId?: string; serviceId?: string; label?: string;
    quantity?: number; unitPrice?: number;
  }) => {
    let venta = activeSale;
    if (!venta) {
      venta = await openSale({ clientId: activeLoungeClient?.id ?? null });
      if (!venta) return;
    }
    setSaleBusy(true);
    try {
      const actualizada = await api.post<Sale>(`/sales/${venta.id}/items`, dto);
      setActiveSale(actualizada);
    } catch (e: any) {
      showToast('No se pudo agregar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale, activeLoungeClient, openSale]);

  const removeSaleItem = useCallback(async (itemId: string) => {
    if (!activeSale) return;
    setSaleBusy(true);
    try {
      setActiveSale(await api.delete<Sale>(`/sales/${activeSale.id}/items/${itemId}`));
    } catch {
      showToast('No se pudo quitar la línea', 'Inténtalo de nuevo.', 'warning');
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale]);

  const setSaleItemQty = useCallback(async (itemId: string, quantity: number) => {
    if (!activeSale) return;
    // Optimista: el contador responde al toque, no al viaje al servidor
    setActiveSale(v => v && ({
      ...v,
      items: quantity > 0
        ? v.items.map(i => i.id === itemId
            ? { ...i, quantity, lineTotal: Number(i.unitPrice) * quantity }
            : i)
        : v.items.filter(i => i.id !== itemId),
    }));
    try {
      setActiveSale(await api.patch<Sale>(`/sales/${activeSale.id}/items/${itemId}`, { quantity }));
    } catch {
      showToast('No se pudo cambiar la cantidad', 'Inténtalo de nuevo.', 'warning');
    }
  }, [activeSale]);

  const toggleSaleItemCourtesy = useCallback(async (itemId: string) => {
    if (!activeSale) return;
    setSaleBusy(true);
    try {
      setActiveSale(await api.post<Sale>(`/sales/${activeSale.id}/items/${itemId}/courtesy`, {}));
    } catch {
      showToast('No se pudo cambiar la línea', 'Inténtalo de nuevo.', 'warning');
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale]);

  const setSaleItemStaff = useCallback(async (itemId: string, staffId: string | null) => {
    if (!activeSale) return;
    const quien = staffId ? (especialistas ?? []).find(e => e.id === staffId) : null;
    // Se ve al instante; si el servidor dice que no, vuelve como estaba
    setActiveSale(v => !v ? v : ({
      ...v, items: v.items.map(i => i.id === itemId ? { ...i, staffId, staffName: quien?.name ?? null } : i),
    }));
    try {
      setActiveSale(await api.patch<Sale>(`/sales/${activeSale.id}/items/${itemId}/staff`, { staffId }));
    } catch (e: any) {
      setActiveSale(activeSale);
      showToast('No se pudo cambiar quién lo hizo', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    }
    // `especialistas` se declara más abajo: se lee al tocar, no al pintar
  }, [activeSale]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSalePriceList = useCallback(async (priceListId: string | null) => {
    if (!activeSale) return;
    setSaleBusy(true);
    try {
      // El backend revalora las líneas: el descuento se ve al instante
      setActiveSale(await api.patch<Sale>(`/sales/${activeSale.id}/pricelist`, { priceListId }));
    } catch {
      showToast('No se pudo cambiar la lista', 'Inténtalo de nuevo.', 'warning');
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale]);

// ── Folios abiertos (modelo hotel) ───────────────────────────────────
  // Varias cuentas vivas a la vez: la clienta con cita, la amiga que vino a
  // acompañarla y se tomó dos tragos, y el mostrador para quien pasa a
  // comprar sin cita.
  // ── Monedas y denominaciones ─────────────────────────────────────────
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const baseCurrency = currencies.find(c => c.isBase) ?? null;

  const loadCurrencies = useCallback(async () => {
    try { setCurrencies(await api.get<Currency[]>('/currencies') ?? []); }
    catch { setCurrencies([]); }
  }, []);

  const saveCurrency = useCallback(async (dto: Partial<Currency> & { id?: string }) => {
    try {
      if (dto.id) await api.patch(`/currencies/${dto.id}`, dto);
      else await api.post('/currencies', dto);
      await loadCurrencies();
    } catch (e: any) {
      showToast('No se pudo guardar la moneda', e?.message ?? 'Revisa los datos.', 'warning');
    }
  }, [loadCurrencies]);

  const deleteCurrency = useCallback(async (id: string) => {
    try { await api.delete(`/currencies/${id}`); await loadCurrencies(); }
    catch (e: any) { showToast('No se pudo quitar', e?.message ?? '', 'warning'); }
  }, [loadCurrencies]);

  const addDenomination = useCallback(async (currencyId: string, value: number, kind = 'bill') => {
    try { await api.post(`/currencies/${currencyId}/denominations`, { value, kind }); await loadCurrencies(); }
    catch { showToast('No se pudo agregar', 'Revisa el valor.', 'warning'); }
  }, [loadCurrencies]);

  const removeDenomination = useCallback(async (denomId: string) => {
    try { await api.delete(`/currencies/denominations/${denomId}`); await loadCurrencies(); }
    catch { showToast('No se pudo quitar', 'Inténtalo de nuevo.', 'warning'); }
  }, [loadCurrencies]);

  const [openFolios, setOpenFolios] = useState<Sale[]>([]);

  const loadOpenFolios = useCallback(async () => {
    try {
      setOpenFolios(await api.get<Sale[]>('/sales/folios/open') ?? []);
    } catch { setOpenFolios([]); }
  }, []);
  useEffect(() => { loadOpenFoliosRef.current = loadOpenFolios; }, [loadOpenFolios]);

  // El contador rojo tiene que estar vivo desde que se abre el sistema, no
  // solo cuando alguien entra a Caja: si no, nadie se entera de la comanda
  // olvidada hasta que ya se fue la clienta.
  useEffect(() => { void loadOpenFolios(); }, [loadOpenFolios]);

  // El aviso en vivo cierra el último agujero del contador rojo: una comanda
  // abierta o cobrada desde OTRO dispositivo ya no espera a que alguien toque
  // algo en este para aparecer.
  useEffect(() => alRecibir('ventas:cambio', () => { void loadOpenFolios(); }), [loadOpenFolios]);

  // Y tiene que seguir siendo cierto: cada vez que la comanda activa cambia
  // de importe —se sirvió algo, se quitó, se abonó— la lista se recarga. Sin
  // esto el número del menú se quedaba con el saldo de hace cinco minutos.
  useEffect(() => {
    if (!activeSale?.id) return;
    void loadOpenFolios();
  }, [activeSale?.id, activeSale?.total, activeSale?.paidTotal, loadOpenFolios]);

  const selectFolio = useCallback(async (saleId: string) => {
    setSaleBusy(true);
    try {
      setActiveSale(await api.get<Sale>(`/sales/${saleId}`));
    } catch {
      showToast('No se pudo abrir la comanda', 'Inténtalo de nuevo.', 'warning');
    } finally { setSaleBusy(false); }
  }, []);

  /**
   * Red de seguridad: si una cita quedó en atención sin comanda —porque se
   * marcó antes de que existiera esta función, o porque algo falló— desde la
   * propia cita se puede abrir. Es idempotente: si ya existe, devuelve esa.
   */

  // ═══════════════════════════════════════════════════════════════════
  //  SALA Y TURNOS
  // ═══════════════════════════════════════════════════════════════════

  const [sala, setSala] = useState<SalaEnVivo | null>(null);
  const [salaCargando, setSalaCargando] = useState(false);
  const [zonas, setZonas] = useState<SalonZone[]>([]);
  const [especialistas, setEspecialistas] = useState<SalonStaff[]>([]);

  /**
   * `silencioso` a propósito: la pantalla de sala se refresca sola cada pocos
   * segundos y no puede parpadear un "Cargando…" en cada vuelta. Solo la
   * primera carga muestra el estado.
   */
  const salaCargadaRef = useRef(false);
  const loadSala = useCallback(async () => {
    // Con un ref y no leyendo `sala`: dentro de un useCallback sin
    // dependencias, `sala` se queda congelada en null para siempre y el
    // "Cargando…" saldría en cada vuelta del refresco.
    if (!salaCargadaRef.current) setSalaCargando(true);
    try {
      setSala(await api.get<SalaEnVivo>('/salon/sala'));
      salaCargadaRef.current = true;
    } catch {
      /* la sala es una vista: si falla una vuelta, se reintenta a la
         siguiente sin molestar con un toast cada 8 segundos */
    } finally { setSalaCargando(false); }
  }, []);

  const loadZonas = useCallback(async () => {
    try { setZonas(await api.get<SalonZone[]>('/salon/zones?todas=true') ?? []); return true; }
    catch { setZonas([]); return false; }
  }, []);

  const loadEspecialistas = useCallback(async () => {
    try { setEspecialistas(await api.get<SalonStaff[]>('/salon/staff?todos=true') ?? []); }
    catch { setEspecialistas([]); }
  }, []);

  const guardarZona = useCallback(async (dto: any): Promise<boolean> => {
    try {
      if (dto.id) await api.patch(`/salon/zones/${dto.id}`, dto);
      else await api.post('/salon/zones', dto);
      await loadZonas();
      return true;
    } catch (e: any) {
      showToast('No se pudo guardar la zona', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      return false;
    }
  }, [loadZonas]);

  const eliminarZona = useCallback(async (id: string) => {
    try {
      const r = await api.delete<any>(`/salon/zones/${id}`);
      await loadZonas();
      if (r?.desactivada) {
        showToast(
          'Zona desactivada',
          `Tiene ${r.turnos} turno${r.turnos === 1 ? '' : 's'} en el histórico, así que no se borra: deja de usarse y ya.`,
          'info',
        );
      }
    } catch (e: any) {
      showToast('No se pudo quitar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    }
  }, [loadZonas]);

  const guardarEspecialista = useCallback(async (dto: any): Promise<boolean> => {
    try {
      if (dto.id) await api.patch(`/salon/staff/${dto.id}`, dto);
      else await api.post('/salon/staff', dto);
      await loadEspecialistas();
      return true;
    } catch (e: any) {
      showToast('No se pudo guardar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      return false;
    }
  }, [loadEspecialistas]);

  const eliminarEspecialista = useCallback(async (id: string) => {
    try {
      const r = await api.delete<any>(`/salon/staff/${id}`);
      await loadEspecialistas();
      if (r?.desactivada) {
        showToast(
          'Especialista desactivada',
          'Tiene citas o turnos en el histórico. Se desactiva para no dejar esos registros sin autor.',
          'info',
        );
      }
    } catch (e: any) {
      showToast('No se pudo quitar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    }
  }, [loadEspecialistas]);

  const darTurno = useCallback(async (dto: any): Promise<QueueTicket | null> => {
    try {
      const t = await api.post<QueueTicket>('/salon/tickets', dto);
      await loadSala();
      showToast('Turno ' + t.code, `${t.displayName}${t.zone ? ` · ${t.zone.name}` : ''}`, 'success');
      return t;
    } catch (e: any) {
      showToast('No se pudo dar el turno', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      return null;
    }
  }, [loadSala]);

  const accionTurno = useCallback(async (
    id: string, accion: 'call' | 'serve' | 'finish' | 'cancel' | 'no-show', body?: any,
  ) => {
    try {
      await api.post(`/salon/tickets/${id}/${accion}`, body ?? {});
      await loadSala();
    } catch (e: any) {
      showToast('No se pudo actualizar el turno', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    }
  }, [loadSala]);

  const moverTurno = useCallback(async (id: string, dto: any) => {
    try {
      await api.patch(`/salon/tickets/${id}`, dto);
      await loadSala();
    } catch (e: any) {
      showToast('No se pudo mover', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    }
  }, [loadSala]);

  const abrirComandaDeCita = useCallback(async (
    apt: { id: string; clientId?: string | null; clientName?: string },
  ): Promise<Sale | null> => {
    setSaleBusy(true);
    try {
      const venta = await api.post<Sale>('/sales/open', {
        clientId: apt.clientId ?? null,
        appointmentId: apt.id,
        ...(apt.clientId ? {} : { label: apt.clientName || 'Sin ficha' }),
      });
      setActiveSale(venta);
      await loadOpenFolios();
      return venta;
    } catch (e: any) {
      showToast('No se pudo abrir la comanda', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      return null;
    } finally { setSaleBusy(false); }
  }, [loadOpenFolios]);

  const asignarClientaAFolio = useCallback(async (
    saleId: string, clientId: string | null,
  ): Promise<boolean> => {
    setSaleBusy(true);
    try {
      const venta = await api.patch<Sale>(`/sales/${saleId}/client`, { clientId });
      setActiveSale(venta);
      await loadOpenFolios();
      showToast(
        clientId ? 'Cuenta asignada' : 'Cuenta devuelta a mostrador',
        clientId ? 'Se aplicó su lista de precios y entraron sus citas de hoy.' : '',
        'success',
      );
      return true;
    } catch (e: any) {
      showToast('No se pudo asignar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      return false;
    } finally { setSaleBusy(false); }
  }, [loadOpenFolios]);

  /**
   * Cerrar una pestaña de comanda.
   *
   * Vacía se anula de verdad —no hay nada que perder y si no se queda ahí
   * colgada para siempre, que es justo lo que pasaba con las cuentas de
   * mostrador abiertas por error. Con líneas NO se borra: solo se deja de
   * mirar, y sigue en Comandas abiertas hasta que alguien la cobre.
   */
  const cerrarFolio = useCallback(async (saleId: string) => {
    const f = (await api.get<Sale>(`/sales/${saleId}`).catch(() => null));
    const vacia = !!f && !(f.items ?? []).length && !(f.payments ?? []).length;
    setSaleBusy(true);
    try {
      if (vacia) {
        await api.post(`/sales/${saleId}/void`, { motivo: 'Cuenta vacía, cerrada desde la caja' });
        showToast('Cuenta cerrada', 'Estaba vacía, así que se anuló.', 'success');
      } else {
        // Nada de "se quitó de la vista": la pestaña sale de openFolios, así
        // que seguiría ahí y el mensaje sería mentira. Se dice la verdad.
        showToast('No se puede cerrar', 'Tiene consumo. Cóbrala, o quita sus líneas y ciérrala.', 'warning');
      }
      if (vacia) setActiveSale(a => (a?.id === saleId ? null : a));
      await loadOpenFolios();
    } catch (e: any) {
      showToast('No se pudo cerrar', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    } finally { setSaleBusy(false); }
  }, [loadOpenFolios]);

  const newCounterFolio = useCallback(async (label?: string): Promise<Sale | null> => {
    setSaleBusy(true);
    try {
      // Sin clientId: cuenta de mostrador, sin ficha ni cita
      const venta = await api.post<Sale>('/sales/open', { label: label ?? 'Mostrador', ...(sedeLocal() ? { locationId: sedeLocal() } : {}) });
      setActiveSale(venta);
      await loadOpenFolios();
      return venta;
    } catch {
      showToast('No se pudo abrir la cuenta', 'Inténtalo de nuevo.', 'warning');
      return null;
    } finally { setSaleBusy(false); }
  }, [loadOpenFolios]);

  const moveSaleItem = useCallback(async (itemId: string, toSaleId: string) => {
    if (!activeSale) return;
    setSaleBusy(true);
    try {
      await api.post(`/sales/${activeSale.id}/items/${itemId}/move`, { toSaleId });
      // Las dos cuentas cambiaron: recargamos la activa y la lista
      setActiveSale(await api.get<Sale>(`/sales/${activeSale.id}`));
      await loadOpenFolios();
    } catch {
      showToast('No se pudo mover la línea', 'Inténtalo de nuevo.', 'warning');
    } finally { setSaleBusy(false); }
  }, [activeSale, loadOpenFolios]);

  const paySale = useCallback(async (dto: {
    method: string; amount: number; tip?: number; reference?: string; currency?: string;
  }) => {
    if (!activeSale) return;
    setSaleBusy(true);
    try {
      setActiveSale(await api.post<Sale>(`/sales/${activeSale.id}/payments`, dto));
    } catch (e: any) {
      showToast('No se pudo registrar el cobro', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale]);

  const closeSale = useCallback(async (permitirSinPagar = false): Promise<boolean> => {
    if (!activeSale) return false;
    setSaleBusy(true);
    try {
      // Aquí el backend descuenta inventario: si falta stock, no cierra
      await api.post<Sale>(`/sales/${activeSale.id}/close`, { permitirSinPagar });
      setActiveSale(null);
      void loadOpenFolios();
      showToast('Comanda cobrada', 'Las recetas del servicio ya se descontaron.', 'success');
      void loadLoungeEvents({ range: 'today' });
      return true;
    } catch (e: any) {
      showToast('No se pudo cerrar', e?.message ?? 'Revisa el stock.', 'warning');
      return false;
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale, loadLoungeEvents, loadOpenFolios]);

  const dejarFiao = useCallback(async (dto: { fechaPromesa?: string | null; nota?: string | null }) => {
    if (!activeSale) return null;
    setSaleBusy(true);
    try {
      const r = await api.post<{ estado: 'fiado' | 'esperando'; solicitud?: any }>(`/fiao/ventas/${activeSale.id}`, dto);
      if (r?.estado === 'fiado') {
        setActiveSale(null);
        void loadOpenFolios();
        showToast('Quedó fiado', 'La cuenta pasó a Caja, Fiao. Ahí se abona.', 'success');
        void loadLoungeEvents({ range: 'today' });
      }
      return r ?? null;
    } catch (e: any) {
      showToast('No se pudo dejar fiao', e?.message ?? 'Inténtalo de nuevo.', 'warning');
      return null;
    } finally {
      setSaleBusy(false);
    }
  }, [activeSale, loadLoungeEvents, loadOpenFolios]);

  const refrescarComanda = useCallback(async () => {
    if (!activeSale) return;
    try {
      const v = await api.get<Sale>(`/sales/${activeSale.id}`);
      if (v?.status !== 'open') { setActiveSale(null); void loadOpenFolios(); }
      else setActiveSale(v);
    } catch { /* se queda como estaba */ }
  }, [activeSale, loadOpenFolios]);

  // Al cambiar la clienta del sillón, traemos su ticket abierto si lo hay
  useEffect(() => {
    if (!activeLoungeClient) { setActiveSale(null); return; }
    let cancelado = false;
    api.get<Sale[]>(`/sales?status=open&clientId=${activeLoungeClient.id}&limit=1`)
      .then(v => { if (!cancelado) setActiveSale(v?.[0] ?? null); })
      .catch(() => { if (!cancelado) setActiveSale(null); });
    return () => { cancelado = true; };
  }, [activeLoungeClient?.id]);

  const serveHospitalityItem = useCallback((
    item: string,
    extra?: { refId?: string; amount?: number },
  ) => {
    void recordLoungeEvent({
      kind: extra?.amount ? 'sale' : 'courtesy',
      label: item,
      clientId: activeLoungeClient?.id ?? null,
      clientName: activeLoungeClient?.name ?? null,
      refId: extra?.refId ?? null,
      amount: extra?.amount ?? null,
    });
  }, [activeLoungeClient, recordLoungeEvent]);
  const playMusicForClient = useCallback((client: Client) => {
    setActiveLoungeClient(client);
    const pref = client.hospitality?.musicVibe;
    const idx = pref ? loungeTracks.findIndex(t => t.vibe.toLowerCase().includes(pref.toLowerCase())) : -1;
    playTrack(idx >= 0 ? idx : 0);
  }, [loungeTracks, playTrack]);

  // ── Price Lists CRUD ────────────────────────────────────────────────────────
  const loadPriceLists = useCallback(async () => {
    setIsLoadingPriceLists(true);
    try {
      const data = await api.get<any[]>('/price-lists');
      setPriceLists(data.map(mapApiPriceList));
    } catch (e) { console.error('Failed to load price lists', e); }
    finally { setIsLoadingPriceLists(false); }
  }, []);

  const createPriceList = useCallback(async (dto: { name: string; description?: string; isDefault?: boolean; rules: Omit<PriceListRule, 'id'>[]; etiqueta?: string | null; aiInforma?: boolean; startDate?: string; endDate?: string }): Promise<PriceList> => {
    const res = await api.post<any>('/price-lists', dto);
    const pl = mapApiPriceList(res);
    setPriceLists(p => [...p, pl]);
    return pl;
  }, []);

  const updatePriceList = useCallback(async (id: string, dto: { name?: string; description?: string; isDefault?: boolean; rules?: Omit<PriceListRule, 'id'>[]; etiqueta?: string | null; aiInforma?: boolean; startDate?: string; endDate?: string }) => {
    const res = await api.patch<any>(`/price-lists/${id}`, dto);
    setPriceLists(p => p.map(x => x.id === id ? mapApiPriceList(res) : x));
  }, []);

  const deletePriceList = useCallback(async (id: string) => {
    await api.delete(`/price-lists/${id}`);
    setPriceLists(p => p.filter(x => x.id !== id));
  }, []);

  const assignPriceList = useCallback(async (priceListId: string, clientId: string) => {
    await api.post(`/price-lists/${priceListId}/assign/${clientId}`, {});
    setClients(c => c.map(x => x.id === clientId ? { ...x, priceListId } : x));
  }, []);

  const unassignPriceList = useCallback(async (clientId: string) => {
    await api.delete(`/price-lists/unassign/${clientId}`);
    setClients(c => c.map(x => x.id === clientId ? { ...x, priceListId: undefined } : x));
  }, []);
  // ───────────────────────────────────────────────────────────────────────────

  const loadIngredients = useCallback(async (serviceId: string): Promise<ServiceIngredient[]> => {
    const data = await api.get<ServiceIngredient[]>(`/services/${serviceId}/ingredients`);
    return data;
  }, []);

  const saveIngredients = useCallback(async (
    serviceId: string,
    ingredients: Omit<ServiceIngredient, 'id' | 'product'>[],
  ): Promise<ServiceIngredient[]> => {
    const data = await api.put<ServiceIngredient[]>(`/services/${serviceId}/ingredients`, { ingredients });
    return data;
  }, []);

  return (
    <AppContext.Provider value={{
      currentScreen, navigateTo, navigateToCatalog, screenHistory, goBack, catalogDeepLink, clearCatalogDeepLink,
      clients, isLoadingClients, clientsHasMore, clientsTotal,
      cargarMasClientas, buscarClientas,
      addClient, updateClient, deleteClient, restaurarClienta,
      services, addService, updateService, deleteService, toggleServiceAi, copiarServicio, ponerEspecialistasServicio, guardarServiciosDeEspecialista, preciosServicioEnSedes, preciosProductoEnSedes,
      ponerFotoServicio, quitarFotoServicio, ponerFotoProducto, quitarFotoProducto, galeriaServicio, galeriaProducto,
      products, addProduct, updateProduct, deleteProduct, usarPrecioDelSalon, toggleProductAi,
      appointments, addAppointment, updateAppointmentStatus, confirmarCita, registrarAdelanto, adelantoNoLlego, deleteAppointment, moverCita,
      preguntar, consulta,
      conversations, activeConversationId, setActiveConversationId, marcarLeida,
      avisosAtencion, abrirConversacion, descartarAviso,
      toggleChatAiStatus, sendMessageToConversation, recargarConversaciones: loadConversations, cargarAnteriores, startChatWithClient,
      botConfigs, recargarBots: loadBots, toggleBotChannel, updateBotMessage, sedeBots, elegirSedeBots, ponerTodasLasSedes, ponerListas,
      settings, updateSettings,
      metricsPeriod, setMetricsPeriod,
      categorias, cargarCategorias, recargarCatalogo, categoriasDe, categoriaPorClave, crearCategoria, editarCategoria, quitarCategoria,
      guardarRecetaProducto,
      systemLogs, addSystemLog,
      toast, showToast, dismissToast,
      showSplash, triggerSplash, closeSplash, isPhoneFrame, setIsPhoneFrame,
      loungeTracks, currentTrackIndex, currentTrack, isPlayingLounge,
      activeLoungeClient, loungeClients, setLoungeClients, toggleLoungeClient,
      bienvenida, cerrarBienvenida,
      activeSale, saleBusy, openSale, addSaleItem, removeSaleItem,
      setSaleItemQty, toggleSaleItemCourtesy, setSaleItemStaff, setSalePriceList, paySale, closeSale, dejarFiao, refrescarComanda,
      sala, salaCargando, loadSala,
      zonas, loadZonas, guardarZona, eliminarZona,
      especialistas, loadEspecialistas, guardarEspecialista, eliminarEspecialista,
      darTurno, accionTurno, moverTurno,
      openFolios, loadOpenFolios, abrirComandaDeCita, asignarClientaAFolio, cerrarFolio,
      selectFolio, newCounterFolio, moveSaleItem,
      currencies, baseCurrency, loadCurrencies, saveCurrency, deleteCurrency,
      addDenomination, removeDenomination,
      loungeEvents, loungeEventsLoading, loungeEventsHasMore,
      loadLoungeEvents, recordLoungeEvent, reportBrokenTrack,
      ytRotos, marcarPistaRota,
      playTrack, togglePlayLounge, nextLoungeTrack, prevLoungeTrack,
      addTrackToLounge, removeLoungeTrack, setActiveLoungeClient,
      serveHospitalityItem, playMusicForClient,

      priceLists, isLoadingPriceLists, loadPriceLists,
      createPriceList, updatePriceList, deletePriceList,
      assignPriceList, unassignPriceList,
      loadIngredients, saveIngredients,
      youtubeEmbed, setYoutubeEmbed, youtubeAnchorEl,
      ytAnchorKey, setYtLoungeAnchor, setYtDockAnchor, ytFullscreen,
      ytShowVideo, setYtShowVideo,
      ytBlocks, setYtBlocks, ytMixMode, setYtMixMode,
      peticiones, loadPeticiones, quitarPeticion,
      playlists, selectedPlaylistIds, loadPlaylists, togglePlaylistSelected,
      createPlaylist, deletePlaylist, addTrackToPlaylist, addTracksToPlaylist,
      updatePlaylist, reorderPlaylistTracks, removeTrackFromPlaylist,
      ytPlayerRef, ytQueue, ytOrder, ytIndex, ytPlaying, ytShuffle, ytRepeatMode,
      ytMuted, ytVolume, ytDuration, ytReady,
      setYtQueue, setYtPlaying, setYtReady, setYtTime: ponerSegundoMusica, setYtDuration,
      ytPlayIndex, ytToggle, ytNext, ytPrev, ytOnEnded, ytSeek, ytSetVolume,
      ytToggleMute, toggleYtShuffle, cycleYtRepeat,
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within an AppProvider');
  return ctx;
};
