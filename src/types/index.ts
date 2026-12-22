/** super_admin: el dueño de la plataforma Lalan (ve la landing y el piloto; puede todo lo de un admin) */
/** especialista = una especialista del salón con entrada limitada (Mis citas y lo que la dueña le permita) */
export type UserRole = 'admin' | 'assistant' | 'support' | 'super_admin' | 'especialista';

/** ¿Tiene que confirmar su correo? obligatoria = dueñas; opcional = equipo */
export type ConfirmacionCorreo = 'obligatoria' | 'opcional';

export interface UserProfile {
  id: string;
  name: string;
  role: UserRole;
  roleTitle: string;
  avatar: string;
  badgeColor: string;
  description: string;
  /** Entró con una clave temporal: antes de usar la app, pone la suya */
  debeCambiarClave?: boolean;
  /** Sesión de soporte de Lalan dentro de este salón */
  soporte?: { negocio: string; soloLectura?: boolean; motivo?: string | null };
  /** Su correo (puede no tener: entra con usuario o teléfono) */
  correo?: string | null;
  usuario?: string | null;
  /** Si tiene que confirmar su correo al entrar */
  confirmarCorreo?: ConfirmacionCorreo | null;
  /** Versión de los términos que la administración del salón tiene que aceptar al entrar (null = nada) */
  aceptarTerminos?: string | null;
  /** Solo la asistente: lo que la dueña le dejó hacer. null = todo; undefined = aún no se sabe */
  permisos?: Partial<Record<string, boolean>> | null;
  /** El equipo: el nombre de su rol de Lalan (Recepción, Caja…) */
  rolNombre?: string | null;
  /** Super admin y soporte sin verificación en dos pasos: la app se la pide antes de seguir */
  configurarDosPasos?: boolean;
  /** Solo el equipo de Lalan (rol support): su perfil, lo que tiene encendido y si ve todos los salones o los suyos */
  equipo?: ResumenEquipo | null;
  permissions: {
    canViewMetrics: boolean;
    canManageBots: boolean;
    canEditConfig: boolean;
    canManageCalendar: boolean;
    canManageChats: boolean;
    canAccessSystemLogs: boolean;
  };
}

/**
 * Clave de una categoría del salón (GET /categories). Ya no es una lista
 * fija: cada salón crea las suyas. Las iniciales conservan sus claves de
 * siempre ("nails", "hair"…), por eso los datos viejos siguen valiendo.
 */
export type ServiceCategory = string;

export type TipoCategoria = 'service' | 'product';
/** Cómo se ofrece en el Lounge lo de una categoría de productos */
export type PapelEnLounge = 'none' | 'drink' | 'food';

export interface CategoriaCatalogo {
  id: string;
  kind: TipoCategoria;
  key: string;
  name: string;
  icon: string | null;
  color: string | null;
  description: string | null;
  sortOrder: number;
  active: boolean;
  loungeRole: PapelEnLounge;
  discountPercent: number;
  papelEnLounge: { codigo: PapelEnLounge; id: number; descripcion: string };
  /** Servicios o productos activos dentro */
  usos: number;
}

export interface PriceTier {
  id: string;
  name: string; // e.g. 'Precio Estándar', 'Precio VIP Frecuente', 'Retoque / Mantenimiento', 'Largo / Extra Glam', 'Happy Hour Promoción'
  price: number;
  description?: string;
  isDefault?: boolean;
  /** false = solo la usa el salón (un precio VIP o interno): la asistente no la ofrece */
  aiOfrece?: boolean;
  /** false = no se ve en la Vitrina */
  enVitrina?: boolean;
}

/** Cómo habla del precio la asistente: lo dice, "desde" el más bajo, o no lo dice (lo confirma el salón) */
export type ModoPrecioAsistente = 'exacto' | 'desde' | 'consultar';

export interface SalonService {
  id: string;
  /** La sede que lo ofrece; null = todas las sedes */
  locationId?: string | null;
  /** Sedes donde el servicio del salón no se ofrece (tienen su copia o lo quitaron) */
  ocultoEn?: string[];
  name: string;
  category: ServiceCategory;
  categoryName: string;
  price: number; // Base reference price
  /** Moneda del precio (puede no ser la del salón: se convierte al cobrar e informar) */
  currencyCode?: string;
  durationMinutes: number;
  icon: string;
  color: string;
  popular?: boolean;
  description?: string;
  /** Lo que Lalan dice para recomendarlo en los chats */
  lalanDice?: string;
  aiAvailable: boolean; // Accessible by the AI Chat Bot to offer
  /** Sale en la Vitrina (la página pública de reservas) */
  enVitrina?: boolean;
  /** Cómo se ve el precio en la Vitrina (aparte de la asistente) */
  vitrinaPrecio?: ModoPrecioAsistente;
  priceTiers: PriceTier[]; // Multiple pricing table
  /** Cómo habla del precio la asistente */
  aiPrecio?: ModoPrecioAsistente;
  /** Su foto (para el catálogo y la Vitrina). Puesta dentro de una sede, es de esa sede */
  fotoId?: string | null;
  /** Las demás fotos del carrusel, en orden, después de `fotoId` (hasta 10 en total) */
  masFotos?: string[];
  /** Quiénes lo hacen (ids de especialistas). Vacío = la gente de la zona que tiene su categoría */
  especialistaIds?: string[];
}

/** Clave de una categoría de productos del salón (ver ServiceCategory) */
export type ProductCategory = string;

export interface LineaDeReceta {
  id?: string;
  ingredientId: string;
  nombre?: string;
  quantity: number;
  unit: string;
  notes?: string | null;
  unidadDelInsumo?: string;
  contenidoDelInsumo?: number | null;
  /** En qué viene el contenido del insumo (ml, g, oz, L) */
  unidadDelContenido?: string | null;
}

export interface SalonProduct {
  id: string;
  name: string;
  category: ProductCategory;
  categoryName: string;
  sku: string;
  basePrice: number;
  /** Moneda del precio (puede no ser la del salón: se convierte al cobrar e informar) */
  currencyCode?: string;
  /** Con una sede activa, lo que hay en esa sede; en "Todas las sedes", el total */
  stock: number;
  /** Cuánto hay en cada sede activa del salón */
  stockPorSede?: { locationId: string; nombre: string; stock: number }[];
  /** Existencias de antes de las sedes que aún no están en ninguna */
  stockSinSede?: number;
  /** true = la sede activa cobra su propio precio, no el del salón */
  precioPropio?: boolean;
  /** El precio del salón: lo cobran las sedes sin precio propio */
  precioSalon?: { basePrice: number; currencyCode?: string };
  /** Las sedes que cobran su propio precio */
  preciosPorSede?: { locationId: string; nombre: string; basePrice: number; currencyCode: string; priceTiers?: PriceTier[] }[];
  unit: string;        // ml | g | oz | L | unit
  unitQty?: number;    // contenido por unidad (ej: 15 ml por botella)
  unitQtyUnit?: string; // unidad del contenido (ml, g, oz, L)
  /** Su foto (para el catálogo y la Vitrina): la misma en todas las sedes */
  fotoId?: string | null;
  /** Las demás fotos del carrusel, en orden, después de `fotoId` (hasta 10 en total) */
  masFotos?: string[];
  description: string;
  /** Lo que Lalan dice para recomendarlo en los chats */
  lalanDice?: string;
  aiAvailable: boolean; // Accessible by the AI Bot to recommend/sell
  /** Sale en la Vitrina de las sedes que lo manejan, aunque esté en cero */
  enVitrina?: boolean;
  /** Cómo se ve el precio en la Vitrina (aparte de la asistente) */
  vitrinaPrecio?: ModoPrecioAsistente;
  priceTiers: PriceTier[]; // Multiple pricing table
  // ── Costeo e inventario inteligente ──────────────────────────────────
  costPrice?: number;       // costo de compra por unidad base
  minStock?: number;        // stock mínimo de seguridad
  alertThreshold?: number;  // umbral alerta predictiva
  hasLotTracking?: boolean; // control por lote/vencimiento
  lotStrategy?: 'FEFO' | 'FIFO'; // estrategia de deducción
  /** Se prepara al momento: sin existencias propias, al servirlo salen sus ingredientes */
  preparedToOrder?: boolean;
  /** Insumo: solo entra en recetas; no se vende suelto ni lo ofrece Lalan */
  supplyOnly?: boolean;
  /** Preparados: su receta (una porción) */
  receta?: LineaDeReceta[];
  /** Preparados: lo que cuesta una porción según sus insumos */
  costoReceta?: number | null;
  costoRecetaCompleto?: boolean | null;
  /** Preparados: «otros por porción» (hielo, servilleta), en la moneda del salón */
  extraCostPerServing?: number | null;
  /** Preparados: lo que cuesta una porción con todo (receta + otros), en la moneda del salón */
  costoPorcion?: number | null;
  /** Preparados: porciones que alcanzan con lo que hay */
  porcionesPosibles?: number | null;
}

export interface ClientHospitalityPreferences {
  favoriteDrinks: string[]; // e.g. ['Matcha Latte frío', 'Copa de Mimosa', 'Agua de Rosas']
  favoriteSnacks: string[]; // e.g. ['Macarons franceses', 'Frutos rojos']
  musicVibe: string; // e.g. 'Lofi Chillhop & Neo-Soul', 'Acoustic Pop', 'Bossa Nova'
  favoriteArtistsOrSongs: string[]; // e.g. ['Billie Eilish', 'Leon Bridges', 'Norah Jones']
  roomAroma?: string; // e.g. 'Lavanda & Vainilla', 'Eucalipto & Menta'
  temperaturePreference?: 'cálida' | 'fresca' | 'neutra';
  conversationLevel?: 'silenciosa_zen' | 'charla_amigable' | 'solo_consultas';
  notes?: string;
}

export interface LoungeTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  coverUrl: string;
  vibe: string;
  source: 'youtube' | 'spotify' | 'salon_radio';
  externalUrl?: string;
  youtubeId?: string;
  spotifyUri?: string;
  dedicatedForClientName?: string;
}

export type ClientTag = 'vip' | 'frecuente' | 'nuevo' | 'alergico_sensible' | 'puntual' | 'requiere_anticipo';

export interface Client {
  id: string;
  /** Archivada (fecha ISO): fuera del directorio, con su historial entero. Null = activa */
  archivadaEn?: string | null;
  /** Al registrarla: el número era de una archivada y volvió con su historial */
  restaurada?: boolean;
  /** Sedes donde ha tenido citas, compras o chats */
  sedes?: string[];
  name: string;
  phone: string;
  email?: string;
  avatar: string;
  preferredChannel: CommunicationChannel;
  tags: ClientTag[];
  beautyNotes?: string; // Preferencias de color, largo de uñas, estilo de rubio
  medicalOrAllergyNotes?: string; // Alergias a químicos, piel sensible
  hospitality?: ClientHospitalityPreferences; // Preferencias de bebidas, comida y música
  totalVisits: number;
  totalSpent: number;
  lastVisitDate?: string;
  registeredDate: string;
  priceListId?: string;  // lista de precios asignada (undefined = default)
  /** Cómo le habla Lalan. Sin valor: neutro (o masculino si el salón es solo barbería) */
  trato?: TratoCliente | null;
  /** Cómo le habla el salón a ella (de tú, "mi reina"…). Lalan lo usa solo con ella. Vacío: la voz general */
  tratoPersonal?: string | null;
  /** Cumpleaños: "MM-DD" o "AAAA-MM-DD". Lalan lo recuerda en «Tu día» */
  cumpleanos?: string | null;
  /** A domicilio: dónde se la atiende. La primera es la última que usó */
  direcciones?: DireccionClienta[];
}

export type TratoCliente = 'femenino' | 'masculino';

/** confirmed = la confirmó una persona del salón; confirmed_by_ai = la asistente */
export type AppointmentStatus = 'confirmed' | 'confirmed_by_ai' | 'attending' | 'completed' | 'cancelled' | 'pending';
export type CommunicationChannel = 'whatsapp' | 'instagram' | 'messenger';

/** Cómo se le avisó a la clienta desde el número de Lalan (o por qué no se pudo) */
export interface AvisoCita {
  avisada: boolean;
  /** plantilla = WhatsApp con plantilla aprobada, que Meta cobra */
  via?: 'whatsapp' | 'instagram' | 'messenger' | 'plantilla';
  motivo?: string;
}

export interface Appointment {
  id: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  clientAvatar?: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: ServiceCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMinutes: number;
  bufferMinutes?: number; // Descanso entre citas
  price: number;
  /** Moneda del precio de la cita (la de su servicio) */
  currencyCode?: string;
  selectedPriceTierName?: string;
  /** El adelanto que una persona del salón registró que llegó (nunca un porcentaje supuesto) */
  depositPaid: number;
  /** Cómo llegó: transferencia, tarjeta, efectivo, link de pago u otro */
  depositMethod?: MetodoAdelanto | null;
  depositReference?: string | null;
  /** esperando = apartada sin adelanto · comprobante = mandó la foto, falta revisarla · pagado · vencido */
  adelantoEstado?: EstadoAdelanto | null;
  /** Hasta cuándo se le guarda el espacio sin adelanto */
  adelantoVenceEn?: string | null;
  adelantoRegistradoPor?: string | null;
  staffName: string;
  /** La especialista enlazada (si se eligió de la plantilla) */
  staffId?: string | null;
  /** La sede de la cita: la vista calendario filtra por ella */
  locationId?: string | null;
  status: AppointmentStatus;
  /** Por dónde se contacta; 'vitrina' = la clienta reservó sola en la Vitrina */
  channel: CommunicationChannel | 'vitrina';
  notes?: string;
  createdAt: string;
  startsAt?: string;       // ISO full datetime from backend
  completedAt?: string;    // actual service delivery time (may differ from startsAt)
  /** Cuándo llegó de verdad */
  arrivedAt?: string;
  /** Llegó sin cita: la visita se guardó al sentarla (o al cobrarle) */
  sinCita?: boolean;
  /** La agendó la asistente por chat */
  bookedByAssistant?: boolean;
  /** El chat donde escribió con el código de su reserva de la Vitrina: el aviso le llega por ahí, gratis */
  vitrinaChatId?: string | null;
  /** Turno especial: se agendó fuera del horario, con autorización de la dueña */
  fueraDeHorario?: boolean;
  /** Quién del equipo la agendó desde la app */
  createdByName?: string | null;
  /** Quién del salón la confirmó, si llegó pendiente (de la Vitrina, por ejemplo) */
  confirmadaPor?: string | null;
  /** La hora que tenía agendada, si llegó en otro momento y la cita se movió a la hora real */
  originalStartsAt?: string;
  /** El salón le cambió la especialista: con quién era al principio */
  cambioEspecialistaDe?: string | null;
  /** Qué dijo la clienta: 'esperando' | 'acepta' | 'reagendo' | 'cancelo' */
  cambioRespuesta?: string | null;
  /** Sede a domicilio: a dónde va la especialista (null = en el local) */
  domicilio?: DomicilioDeCita | null;
  /** Lo que se cobra por el traslado, aparte del servicio (solo en la primera cita del bloque) */
  trasladoPrecio?: number;
  /** Minutos de ida antes y de vuelta después: bloquean a la especialista */
  trasladoAntesMin?: number;
  trasladoDespuesMin?: number;
}

/** Local (las clientas vienen) o a domicilio (la especialista va a su casa). Cada uno es su propia sede */
export type TipoSede = 'local' | 'domicilio';

/** Cómo se cobra el traslado de una sede a domicilio */
export type CobroTraslado = 'distancia' | 'zonas' | 'fijo' | 'gratis';

export interface ZonaDomicilio { id: string; nombre: string; precio: number; minutos: number }

export interface ConfigDomicilio {
  cobro: CobroTraslado;
  /** Por distancia: lo que se cobra siempre por salir */
  base: number;
  /** Por distancia: cuánto cada km de calle */
  porKm: number;
  /** Lo mínimo por un traslado (0 = sin mínimo) */
  minimo: number;
  /** Hasta cuántos km se va (null = sin tope) */
  maxKm: number | null;
  /** Redondear hacia arriba de tanto en tanto */
  redondeo: number;
  fijo: number;
  zonas: ZonaDomicilio[];
  /** Minutos de ida cuando todavía no se sabe a dónde */
  minutosTraslado: number;
  kmPorHora: number;
  /** De dónde sale la especialista (null = el pin de la sede) */
  salida: { lat: number; lng: number } | null;
  /** Holgura entre una casa y la siguiente, en minutos */
  colchonMin: number;
  /** Topes de la dueña por especialista al día (null = sin tope) */
  maxVisitasDia: number | null;
  maxKmDia: number | null;
}

/** Una casa de la ruta del día (una o varias citas seguidas de la misma clienta) */
export interface ParadaRuta {
  citaIds: string[];
  nombre: string;
  clientId: string | null;
  telefono: string | null;
  servicios: string[];
  direccion: string | null;
  punto: { lat: number; lng: number } | null;
  inicio: string;
  fin: string;
  km: number | null;
  minutosCamino: number;
  caminoManual: boolean;
  salirA: string;
  faltanMin: number;
}

/** La ruta de una especialista ese día */
export interface RutaEspecialista {
  staffId: string | null;
  especialista: string;
  paradas: ParadaRuta[];
  salirA: string | null;
  vuelta: { km: number | null; minutos: number; llegaA: string } | null;
  kmTotal: number;
  tramosSinUbicacion: number;
  minutosManejo: number;
  visitas: number;
  avisos: string[];
  mapa: string | null;
}

export interface RutasDelDia {
  fecha: string;
  sede: string;
  colchonMin: number;
  maxVisitasDia: number | null;
  maxKmDia: number | null;
  rutas: RutaEspecialista[];
}

/** Cómo le llega un aviso a la clienta: Lalan gratis (24 h) o desde el WhatsApp de quien lo toca */
export interface ComoLeLlega {
  lalan: boolean;
  porque: string | null;
  /** wa.me con el texto escrito (la especialista no lo recibe: no ve teléfonos) */
  enlace: string | null;
}

/** Una clienta que queda esperando por un atraso */
export interface AvisoAClienta extends ComoLeLlega {
  citaId: string;
  clientId: string | null;
  nombre: string;
  inicio: string;
  llegaA: string;
  retrasoMin: number;
  texto: string;
}

/** Lo que pasó en la calle (va tarde, se alargó una visita) y a quién atrasa */
export interface ImprevistoRuta {
  especialista: string;
  titulo: string;
  afectadas: AvisoAClienta[];
  nota: string | null;
}

/** Una clienta que vive cerca de una casa de la ruta y no tiene cita */
export interface ClientaCercana extends ComoLeLlega {
  clientId: string;
  nombre: string;
  km: number;
  cercaDe: { citaId: string; nombre: string; especialista: string; staffId: string | null };
  hueco: { inicio: string; minutos: number; cuando: 'antes' | 'despues' };
  ultimaVisita: string | null;
  cadaCuantosDias: number | null;
  leToca: boolean;
  texto: string;
}

export interface CercanasDelDia { fecha: string; radioKm: number; clientas: ClientaCercana[] }

/** El servicio que se agregó en la casa y a quién atrasa */
export interface ServicioAgregado {
  cita: { id: string; servicio: string; inicio: string; minutos: number; precio?: number; moneda?: string };
  imprevisto: ImprevistoRuta;
}

export type ComoSeCalculoTraslado = 'distancia' | 'zona' | 'fijo' | 'gratis' | 'sin_datos' | 'manual';

export interface DomicilioDeCita {
  direccion: string;
  referencia?: string | null;
  lat?: number | null;
  lng?: number | null;
  km?: number | null;
  calculo: ComoSeCalculoTraslado;
  zona?: string | null;
  /** Quién puso el monto a mano */
  calculadoPor?: string | null;
}

/** El traslado aproximado que devuelve el servidor */
export interface EstimacionTraslado {
  calculo: ComoSeCalculoTraslado;
  km: number | null;
  minutos: number;
  precio: number | null;
  zona: { id: string; nombre: string } | null;
  fuera: boolean;
  explicacion: string;
  moneda: string;
  mapa: string | null;
}

/** Una dirección guardada en la ficha (la primera es la última que usó) */
export interface DireccionClienta {
  id: string;
  direccion: string;
  referencia?: string | null;
  lat?: number | null;
  lng?: number | null;
  usadaEn?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'client' | 'bot' | 'agent' | 'system';
  text: string;
  /** ISO: cómo se muestra lo decide la pantalla */
  timestamp: string;
  isAiGenerated?: boolean;
  /** Respuesta que la asistente PROPUSO a una persona; no se le envió a la clienta */
  isSuggestion?: boolean;
  /** Sugerencia «según el horario»: si nadie del salón contesta, Lalan la manda sola a esta hora (ISO) */
  enviarSolaEn?: string | null;
  /** Cómo va el envío a Meta de lo que salió del salón */
  deliveryStatus?: 'pendiente' | 'enviado' | 'entregado' | 'leido' | 'fallido' | null;
  /** Por qué no salió, dicho para una persona */
  failureReason?: string | null;
  appointmentData?: Partial<Appointment>;
  /** texto, imagen, video, nota_voz, documento, sticker… (catálogo TipoContenido) */
  tipo?: string;
  /** La foto, video o documento que vino con el mensaje */
  adjunto?: AdjuntoDeMensaje | null;
  /** El emoji con que la clienta reaccionó a este mensaje */
  reaccion?: string | null;
  /** La clienta lo borró. El equipo solo ve el aviso; el super admin, también el contenido */
  eliminado?: boolean;
  /** De dónde llegó: anuncio, enlace o historia */
  origen?: { tipo: string; id?: string; url?: string; titulo?: string } | null;
  /** Quién del salón lo escribió (equipo o especialista) */
  autorNombre?: string | null;
  /** Aviso de Lalan sobre el trato de una especialista con la clienta */
  conducta?: { gravedad: 'leve' | 'grave'; motivo: string; pausada: boolean } | null;
  /** Una foto o un video de la galería de un servicio que Lalan le mandó (id de la foto del catálogo) */
  fotoCatalogo?: string | null;
}

export interface AdjuntoDeMensaje {
  /** Ya está guardado en el servidor y se puede mostrar */
  tieneArchivo: boolean;
  mime?: string | null;
  nombre?: string | null;
  /** Lo que vio la IA en la foto */
  descripcion?: string | null;
  transcripcion?: string | null;
}

export type ChatStatus = 'ai_active' | 'manual_control' | 'needs_attention';

export interface Conversation {
  id: string;
  /** La sede del chat (con varias, la que eligió la clienta o la del número) */
  locationId?: string;
  /** Entró por un número de todas las sedes y aún no dijo en cuál quiere atenderse */
  sedePorElegir?: boolean;
  /** La dueña empezó este chat desde su WhatsApp Business: Lalan no se mete hasta que la enciendan */
  laEmpezoElNegocio?: string | null;
  clientId?: string;
  clientName: string;
  clientHandle?: string;
  clientPhone?: string;
  /** La foto que se ve: la de su ficha, o la de este canal si la ficha no tiene */
  clientAvatar: string;
  /** La foto de perfil que trajo este canal (Instagram, Messenger), para elegirla en la ficha */
  fotoDelCanal?: string;
  channel: CommunicationChannel;
  status: ChatStatus;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  serviceInterest?: string;
  messages: ChatMessage[];
  /** Quedan mensajes más viejos en el servidor (la bandeja trae solo los últimos) */
  masAntiguos?: boolean;
  /** ISO del último mensaje, para ordenar y para decir "hace 5 min" */
  lastMessageAt?: string;
  /** Hasta cuándo se le puede escribir (24 h desde su último mensaje, regla de Meta) */
  windowExpiresAt?: string | null;
  /** La dueña autorizó que Lalan le agende fuera del horario, hasta esta hora */
  fueraDeHorarioHasta?: string | null;
  fueraDeHorarioPor?: string | null;
  /** Lo que pidió fuera de horario («jueves a las 7:30 p. m., manicure»), esperando el sí o el no de la dueña */
  fueraDeHorarioPedido?: string | null;
  fueraDeHorarioPedidoEn?: string | null;
  /** En pausa por posible spam hasta esta hora: Lalan no contesta, no se guardan archivos */
  silenciadaHasta?: string | null;
  /** Bloqueada por el salón: no se guarda nada de lo que mande */
  bloqueada?: boolean;
  bloqueadaPor?: string | null;
  /** La especialista que atiende el chat ahora (la dirección lo audita y puede tomarlo) */
  especialista?: { userId: string; nombre: string; staffId: string | null } | null;
  especialistaDesde?: string | null;
  /** Quién se lo pasó; null si lo abrió ella desde su cita */
  especialistaPor?: string | null;
  /** Lalan la pausó por un trato grave: no puede escribir hasta que la dirección decida */
  especialistaPausadaAt?: string | null;
  especialistaPausaMotivo?: string | null;
}

export interface ActividadDelCanal {
  respondidos: number;
  sugerencias: number;
  citas: number;
  enAtencion: number;
  ultimaRespuesta: string | null;
}

/** Un evento de la actividad reciente de los chats (Ajustes › Actividad) */
export interface EventoActividad {
  id: string;
  en: string;
  tipo: 'entrada' | 'respuesta' | 'persona' | 'aviso' | 'cita';
  canal: { id: number; codigo: CommunicationChannel; descripcion: string };
  cliente: string;
  texto: string;
  citaInicio?: string;
  conversacionId: string | null;
}

export interface BotChannelConfig {
  id: CommunicationChannel;
  name: string;
  enabled: boolean;
  /** Lo que de verdad pasó hoy en el canal, contado por el backend */
  actividad: ActividadDelCanal;
  welcomeMessage: string;
  offHoursMessage: string;
  /** La cuenta de Meta conectada: phone_number_id, cuenta de IG o página */
  channelIdentifier: string;
  /** Cómo se ve esa cuenta para una persona: "@lalan.ai", el nombre de la página o "Nombre · número" */
  cuentaNombre: string | null;
  /** 'boton_meta' (lo conectó el cliente con el botón) o 'manual' (desde Plataforma) */
  conexion: string | null;
  conectadoEn: string | null;
  /** La sede de la fila (con varias sedes, cada una tiene la suya por canal) */
  locationId: string | null;
  /** La cuenta atiende todas las sedes: Lalan pregunta en cuál quiere atenderse la clienta */
  todasLasSedes: boolean;
  /** Lalan muestra opciones con botón (servicios, sedes, horas). Apagado: conversa sin listas */
  usarListas: boolean;
}

export interface ColorPreset {
  id: string;
  name: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  secondary: string;
  secondaryLight: string;
  secondaryDark: string;
  previewClass: string;
}

export interface ThemePalettePreset {
  id: string;
  name: string;
  subtitle: string; // e.g. "Rosa pastel · Lavanda · Oro"
  icon: string; // e.g. "🌸"
  primary: string; // Color Primario
  accent: string; // Color Acento / Secundario
  tertiary: string; // Color Terciario / Fondo o Tono
  bgTint?: string;
  popular?: boolean;
}

export type ThemeMode = 'light' | 'dark' | 'system';

/** Un turno del día. Horas "HH:mm" locales */
export interface TramoHorario {
  desde: string;
  hasta: string;
}

/** Un día del horario semanal (0 = domingo). Varios turnos = cierra y vuelve a abrir */
export interface DiaDeHorario {
  dia: number;
  abierto: boolean;
  tramos: TramoHorario[];
}

/** Un día (o unas horas) en que una especialista no viene */
export interface AusenciaEspecialista {
  id: string;
  staffId: string;
  /** Fechas locales "2026-10-10", ambas incluidas */
  desde: string;
  hasta: string;
  horaDesde: string | null;
  horaHasta: string | null;
  /** Clave del catálogo de motivos (GET /salon/ausencias/motivos) */
  motivo: string;
  nota?: string | null;
  staff?: { id: string; name: string };
}

export interface MotivoAusencia {
  id: string;
  descripcion: string;
  emoji: string;
}

/**
 * Horario extra de la sede: un rato fuera del horario normal que la dueña
 * abre como último recurso. La Vitrina y Lalan lo ofrecen solo mientras
 * esté encendido (y donde ella diga).
 */
export interface HorarioExtra {
  activo: boolean;
  /** Minutos antes de abrir (0 = no) */
  antesMin: number;
  /** Minutos después de cerrar */
  despuesMin: number;
  /** Solo cuando el horario normal de ese día ya está lleno */
  soloSiLleno: boolean;
  enVitrina: boolean;
  enChat: boolean;
}

/**
 * La última cita del día en la sede: que termine antes de cerrar (lo de
 * siempre), que pueda pasarse `margenMin` minutos, o recibir clientas hasta
 * la hora de cierre aunque el servicio termine después.
 */
export interface CitasAlCierre {
  modo: 'terminan' | 'pasarse' | 'empiezan';
  margenMin: number;
}

export interface SalonBusinessSettings {
  salonName: string;
  /** El nombre de la sede en la que se trabaja ("Tress — Piantini"); el del salón es salonName */
  sede?: string;
  tagline: string;
  phone: string;
  address: string;
  /** País (ISO: "DO") y ciudad de la sede, para las estadísticas de mercado por zona */
  pais?: string | null;
  ciudad?: string | null;
  openingTime: string; // e.g. "09:00"
  closingTime: string; // e.g. "20:00"
  /** Cada día con su horario (cerrar un jueves, media jornada el sábado…) */
  horarioSemanal: DiaDeHorario[];
  /** El rato extra que la dueña abre a voluntad (antes de abrir o después de cerrar), por sede */
  horarioExtra: HorarioExtra;
  /** Si la última cita del día puede terminar después de cerrar (por sede) */
  citasAlCierre?: CitasAlCierre;
  /** Local o a domicilio (cada uno es su propia sede: agenda, caja e inventario aparte) */
  tipo?: TipoSede;
  /** Cómo se cobra el traslado (sede a domicilio) */
  domicilio?: ConfigDomicilio;
  /** El pin de la sede en el mapa (Ajustes → Vitrina): de ahí sale la especialista */
  pin?: { lat: number; lng: number } | null;
  // Appointment timing & buffer parameters
  bufferTimeMinutes: number; // Tiempo de descanso / preparación entre cita y cita (ej. 5, 10, 15 min)
  defaultAppointmentDurationMinutes: number; // Tiempo que dura una cita estándar (ej. 60 min)
  gracePeriodMinutes: number; // Tiempo de tolerancia / gracia para esperar al cliente (ej. 15 min)
  cancellationNoticeHours: number; // Horas mínimas de aviso previo para cancelar
  maxAdvanceBookingDays: number; // Días máximos para agendar a futuro
  // Deposit & AI Booking rules
  requireDeposit: boolean;
  depositPercent: number; // e.g. 30%
  /** Las cuentas a las que se paga el adelanto en esta sede. Lalan las copia tal cual */
  datosDePago?: string;
  /** Un link de pago fijo de la sede (https://…) */
  linkDePago?: string;
  /** Cuánto se le guarda la hora a quien no ha pagado el adelanto */
  adelantoPlazoMinutos?: number;
  aiAutoBooking: boolean;
  /** false = la asistente no da ningún precio por chat (lo confirma el salón) */
  aiDaPrecios?: boolean;
  /** Si la clienta manda nota de voz por WhatsApp, Lalan le contesta con nota de voz (módulo notas_voz) */
  aiNotasDeVoz?: boolean;
  /** Transición: con el salón cerrado contesta Lalan; abierto, espera `aiEsperaMin` minutos a que conteste el salón */
  aiSegunHorario?: boolean;
  aiEsperaMin?: number;
  aiStrictSlots: boolean;
  aiTone: 'friendly_luxury' | 'direct_professional' | 'chic_casual';
  /** Cómo se presenta la asistente con las clientas */
  aiAgentName: string;
  /** Con la asistente pausada, ¿sigue proponiendo respuestas a la humana? */
  aiSuggestWhenPaused: boolean;
  /** Lalan propone sola «Qué dice Lalan» en las fichas del catálogo (de todo el salón) */
  lalanSugiereFichas?: boolean;
  /** Quien escribe por un chat entra a Clientas al primer mensaje (true) o al agendar (false). De todo el salón */
  fichaAlEscribir?: boolean;
  /** Instrucciones propias; null = las de base del sistema */
  aiPrompt: string | null;
  /** Instrucciones para TODAS las sedes del salón (las de la sede mandan sobre estas) */
  aiPromptSalon: string | null;
  /** Aviso por WhatsApp a la dueña cuando un chat pide a una persona o una cita queda sin especialista */
  alertsEnabled: boolean;
  alertPhone: string | null;
  alertContactName: string | null;
  /** Mensajes que cobra Meta: el aviso a la dueña aunque no haya escrito en 24 h */
  avisosPagados: boolean;
  /** Mensajes que cobra Meta: el recordatorio aunque la clienta no haya escrito en 24 h */
  recordatoriosPagados: boolean;
  /** Recordatorios de cita a la clienta por WhatsApp (si el plan los incluye) */
  remindersEnabled: boolean;
  /** Uno el día antes, a la hora de la cita */
  reminderDayBefore: boolean;
  /** Otro unas horas antes (0 = no) */
  reminderHoursBefore: number;
  instagramHandle: string;
  facebookPage: string;
}

export interface SalonMetrics {
  period: 'day' | 'week' | 'month';
  totalRevenue: number;
  revenueGrowthPercent: number;
  clientsCount: number;
  clientsGrowthPercent: number;
  completedAppointments: number;
  aiBookedAppointments: number;
  aiConversionRate: number;
  topServices: {
    category: ServiceCategory;
    name: string;
    count: number;
    revenue: number;
    percentage: number;
    color: string;
  }[];
  peakHours: {
    hour: string;
    busynessScore: number; // 0 - 100
    avgClients: number;
  }[];
  busiestDays: {
    day: string;
    shortDay: string;
    appointments: number;
    isWeekend?: boolean;
  }[];
  channelDistribution: {
    channel: CommunicationChannel;
    name: string;
    percentage: number;
    count: number;
    color: string;
  }[];
}

export interface SystemLog {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  service: 'Meta_Webhook' | 'WhatsApp_Graph_API' | 'Instagram_Graph_API' | 'AI_Scheduler' | 'Auth_Engine';
  message: string;
  payload?: any;
}

export type MetodoAdelanto = 'transfer' | 'card' | 'cash' | 'link' | 'other';
export type EstadoAdelanto = 'esperando' | 'comprobante' | 'pagado' | 'vencido';

/** Lo que el super admin le encendió a alguien del equipo de Lalan (Plataforma → Equipo) */
export interface ResumenEquipo {
  perfil: 'soporte' | 'socio' | 'embajador';
  permisos: Record<string, boolean>;
  alcance: 'todos' | 'suyos';
}
