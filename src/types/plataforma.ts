/** Lo que responde el backend en /plataforma/landing (ver landing.contrato.ts) */
export type Dispositivo = 'movil' | 'tableta' | 'pc';
export type EstadoAplicacion = 'nueva' | 'contactada' | 'aceptada' | 'descartada';

export interface Conteo { id: string; visitas: number }
export interface Opcion { id: string; descripcion: string }

export interface ResumenLanding {
  desde: string;
  hasta: string;
  visitas: number;
  visitantes: number;
  anterior: { visitas: number; visitantes: number; aplicaciones: number };
  duracionMediaSeg: number;
  rebote: number;
  scrollMedio: number;
  porDia: { fecha: string; visitas: number; visitantes: number }[];
  calorHoras: { dia: number; hora: number; visitas: number }[];
  paises: Conteo[];
  ciudades: { id: string; pais: string | null; visitas: number }[];
  dispositivos: { id: Dispositivo; visitas: number }[];
  navegadores: Conteo[];
  sistemas: Conteo[];
  fuentes: Conteo[];
  secciones: { id: string; descripcion: string; visitas: number }[];
  historia: { inicios: number; conSonido: number; finales: number; pantallaCompleta: number; repeticiones: number; visitasQueLaVieron: number };
  piloto: { abrieron: number; aplicaciones: number; nuevas: number };
  clicsDestacados: { detalle: string; clics: number }[];
}

/** Una visita en una fila (Plataforma → Visitas → Visita por visita) */
export interface VisitaFila {
  id: string;
  creadoEn: string;
  /** Igual en todas las visitas de la misma persona ese día (anónimo) */
  persona: string;
  pais: string | null;
  ciudad: string | null;
  dispositivo: Dispositivo;
  navegador: string | null;
  sistema: string | null;
  fuente: string;
  medio: string | null;
  campana: string | null;
  referente: string | null;
  ruta: string;
  duracionSeg: number;
  scrollMax: number;
  secciones: string[];
  clics: number;
  vioHistoria: boolean;
  terminoHistoria: boolean;
  abrioPiloto: boolean;
  envioPiloto: boolean;
  tocoEntrar: boolean;
  tocoWhatsapp: boolean;
  seFueSinMirar: boolean;
}

export interface VisitasPorFila {
  desde: string;
  hasta: string;
  total: number;
  filas: VisitaFila[];
  recortado: boolean;
}

export interface AplicacionPiloto {
  id: string;
  creadoEn: string;
  nombre: string;
  salon: string;
  telefono: string;
  correo: string | null;
  ciudad: string | null;
  tamanoEquipo: string | null;
  servicios: string[];
  planInteres: string | null;
  comoNosConocio: string | null;
  mensaje: string | null;
  estado: EstadoAplicacion;
  notas: string | null;
  fuente: string | null;
  pais: string | null;
  dispositivo: Dispositivo | null;
}

/** «No tengo salón»: alguien que quiere una asistente para otro negocio */
export interface OtroNegocio {
  id: string; creadoEn: string; tipoNegocio: string; queAutomatizar: string[]; nombre: string | null; negocio: string | null;
  telefono: string; detalle: string | null; estado: EstadoAplicacion; notas: string | null; fuente: string | null;
}
export interface ResumenOtrosNegocios { porTipo: (Opcion & { total: number })[]; lista: OtroNegocio[] }

export interface CatalogosPiloto { tiposNegocio: Opcion[]; queAutomatizar: Opcion[]; tamanosEquipo: Opcion[]; servicios: Opcion[]; planes: Opcion[]; comoNosConocio: Opcion[] }

// ── Planes, negocios y usuarios ───────────────────────────────────────

export type ClaveModulo =
  | 'informes' | 'canales_extra' | 'sala_turnos' | 'caja' | 'inventario'
  | 'listas_precios' | 'multimoneda' | 'hospitalidad' | 'lounge_musica' | 'pedir_cancion' | 'recordatorios' | 'quiosco' | 'vitrina' | 'fotos_clientes'
  | 'compras' | 'compras_lalan' | 'planes_seguimiento' | 'llamadas' | 'notas_voz';

export type GrupoModulo = 'atencion' | 'salon' | 'dinero' | 'experiencia';
export interface ModuloCatalogo {
  id: ClaveModulo; nombre: string; descripcion: string; grupo: GrupoModulo; /** Qué deja de funcionar sin él */ queBloquea?: string;
  /** Otro módulo sin el cual este no funciona (Compras necesita Inventario) */
  requiere?: ClaveModulo;
}
/** El plan donde viene un módulo (el más barato que lo trae); precio null = el plan no lo enseña */
export interface DondeViene { clave: string; nombre: string; precio: { monto: number; moneda: string } | null }
export interface CatalogoModulos {
  modulos: ModuloCatalogo[]; siempreIncluido: string[];
  /** Solo en /mi-plan/modulos: en qué plan viene cada módulo (null = en ninguno, se pide aparte) */
  dondeViene?: Partial<Record<ClaveModulo, DondeViene | null>>;
}

export type Recurso = 'mensajesMes' | 'sedes' | 'usuarios' | 'especialistas';
export type Limites = Record<Recurso, number | null> & {
  /** Preguntas por persona al día a la pantalla de Lalan (null = el tope general) */
  preguntasDia?: number | null;
  /** Espacio para «Cómo quedó», en MB (null = sin tope) */
  fotosClientesMB?: number | null;
  /** Llamadas de Lalan al mes (null = sin tope) */
  llamadasMes?: number | null;
  /** Notas de voz de Lalan a clientas al mes (null = sin tope) */
  notasVozMes?: number | null;
};

/** Un paquete de respuestas extra que el salón puede pedir */
export interface PaqueteExtra { respuestas: number; precio: number }
export type Uso = Record<Recurso, number>;

/** Qué hace Lalan cuando se acaban los mensajes del mes: pasar el chat a una persona o atender con un menú sin IA */
export type AlAgotarse = 'persona' | 'menu';

/** La promoción en curso (por ejemplo 2 meses gratis en el plan más alto) */
export interface PromocionVista { hasta: string; planDespues: { id: string; nombre: string } | null }

/** Las respuestas del mes, por partes. limites.mensajesMes es la suma */
export interface CupoDelMes {
  /** Lo que trae el plan en un mes */
  plan: number;
  /** Lo que pasó del mes pasado */
  acumulado: number;
  /** Lo que adelantó el mes pasado y se descuenta este mes */
  deuda: number;
  /** Lo que adelantó este mes del siguiente */
  adelanto: number;
  /** Paquetes comprados este mes */
  extra: number;
  /** Cuántas puede adelantar ahora (0 = no puede) */
  puedeAdelantar: number;
  adelantoMaximo: number;
  acumula: boolean;
  /** Respuestas adelantadas que quedaron por cobrar al cambiar de plan */
  porCobrar: number;
  /** Cuánto suman, en la moneda del plan */
  porCobrarMonto?: number;
  /** Precio de cada respuesta adelantada */
  precioAdelanto?: number;
}

export interface MiPlan {
  plan: { id: string; clave: string; nombre: string } | null;
  cupo?: CupoDelMes | null;
  alAgotarse?: AlAgotarse;
  promocion?: PromocionVista | null;
  modulos: ClaveModulo[];
  limites: Limites;
  uso: Uso;
  nivelMensajes: NivelMensajes;
  siempreIncluido: string[];
  /** Respuestas extra (paquetes) de este mes; ya van sumadas en limites.mensajesMes */
  mensajesExtra?: number;
  paquetes?: PaqueteExtra[];
}

export interface PlanLalan {
  id: string;
  clave: string;
  nombre: string;
  descripcion: string | null;
  precioMensual: number;
  moneda: string;
  orden: number;
  activo: boolean;
  modulos: ClaveModulo[];
  limites: Limites;
  paquetes?: PaqueteExtra[];
  alAgotarse?: AlAgotarse;
  /** Si sale en la página pública */
  enLanding?: boolean;
  /** Si la página muestra el precio de este plan (si no: «Precio a tu medida · Escríbenos») */
  precioPublico?: boolean;
  /** El que la página resalta como recomendado (uno solo) */
  destacado?: boolean;
  /** Cuántas respuestas del mes siguiente puede adelantar la dueña (null = no puede) */
  adelantoMaximo?: number | null;
  /** Si lo que no usa pasa al mes siguiente */
  acumulaSobrante?: boolean;
  /** Precio de cada respuesta adelantada (null = el del paquete más chico) */
  precioAdelanto?: number | null;
  negocios: number;
}

/** Lo que pasa si cambia de plan, para avisarlo antes de confirmar */
export interface VistaCambioDePlan {
  plan: { id: string; nombre: string };
  /** Sedes donde Lalan deja de contestar (pasan los chats a una persona) */
  sedesSinLalan: string[];
  /** Respuestas adelantadas que se le cobran */
  adelanto: { respuestas: number; monto: number; moneda: string };
  modulosQuePierde: string[];
}

/** Lo que viene marcado al crear un salón con promoción */
/** Un combo de oferta: quien elige `planId` prueba gratis `planPruebaId` y luego pasa a `planDespuesId` (null = el mismo) */
export interface OfertaPlan {
  id: string;
  nombre: string;
  planId: string;
  planPruebaId: string;
  meses: number;
  soloDesdeInicio: boolean;
  planDespuesId: string | null;
  activa: boolean;
}

export interface PromocionInicial { meses: number; mesesMaximo: number; planAlto: { id: string; nombre: string } | null; planDespues: { id: string; nombre: string } | null }

export interface NegocioResumen {
  id: string;
  nombre: string;
  slug: string;
  activo: boolean;
  /** Salón de ejemplo para presentar Lalan */
  esEjemplo?: boolean;
  creadoEn: string;
  /** Se registró sola desde la página («Crear mi cuenta») */
  registroPropio?: boolean;
  /** La clave del plan que eligió al registrarse */
  planElegido?: string | null;
  plan: { id: string; nombre: string } | null;
  excepciones: number;
  promoHasta?: string | null;
  porCobrar?: number;
  porCobrarMonto?: number;
  pagadoHasta?: string | null;
  duena: { name: string; email: string; telefono?: string | null; debeCambiarClave: boolean } | null;
  /** Su WhatsApp con Lalan: conectado y encendido, conectado pero apagado, o sin conectar */
  whatsapp?: 'conectado' | 'apagado' | 'sin';
  uso: Uso;
  limites: Limites;
}

/** Las vistas rápidas de la lista de clientes (igual que el backend) */
export type FiltroNegocios = 'todos' | 'activos' | 'suspendidos' | 'promocion' | 'registroPropio' | 'pagoVencido' | 'porCobrar' | 'aunNoEntra' | 'conWhatsapp' | 'sinWhatsapp' | 'ejemplo';
export type OrdenNegocios = 'nuevos' | 'antiguos' | 'nombre';

/** Una página de la lista de clientes, con cuántos hay en cada vista y en cada plan */
export interface PaginaNegocios {
  items: NegocioResumen[];
  total: number;
  pagina: number;
  porPagina: number;
  paginas: number;
  conteos: Record<FiltroNegocios, number>;
  planes: { id: string; nombre: string; cuantos: number }[];
}

export interface NegocioDetalle {
  id: string;
  nombre: string;
  slug: string;
  activo: boolean;
  /** Salón de ejemplo para presentar Lalan */
  esEjemplo?: boolean;
  creadoEn: string;
  /** Se registró sola desde la página («Crear mi cuenta») */
  registroPropio?: boolean;
  /** La clave del plan que eligió al registrarse */
  planElegido?: string | null;
  notasPlataforma: string | null;
  plan: { id: string; nombre: string } | null;
  modulosExtra: ClaveModulo[];
  modulosQuitados: ClaveModulo[];
  promoHasta?: string | null;
  /** A qué plan baja al terminar la promoción (null = al Plan Gratis) */
  planDespuesId?: string | null;
  /** Respuestas adelantadas que quedaron por cobrar al cambiar de plan */
  porCobrar?: number;
  porCobrarMonto?: number;
  /** Hasta cuándo está pagado; con más de 5 días de atraso baja al Plan Gratis (null = no se revisa) */
  pagadoHasta?: string | null;
  limitesPropios: Limites;
  efectivo: { plan: MiPlan['plan']; modulos: ClaveModulo[]; limites: Limites; mensajesExtra?: number; paquetes?: PaqueteExtra[]; cupo?: CupoDelMes | null };
  /** Lo que gastó en IA este mes (exacto, de OpenRouter) */
  gastoIa?: { totalUsd: number; totalPesos: number; porFuentePesos: Record<string, number> } | null;
  /** La versión vigente de los términos y la última que aceptó su administración */
  terminos?: { vigente: string; aceptados: { version: string; en: string; por: string } | null };
  uso: Uso;
  sedes: { id: string; name: string; address: string | null; phone: string | null; alertPhone?: string | null; alertContactName?: string | null }[];
  usuarios: { id: string; name: string; email: string | null; usuario?: string | null; telefono?: string | null; correoConfirmadoEn?: string | null; role: string; active: boolean; debeCambiarClave: boolean }[];
}

export interface UsuarioSalon {
  id: string;
  name: string;
  /** Opcional para el equipo; obligatorio para administración */
  email: string | null;
  /** Para entrar sin correo: "maria.bella" */
  usuario: string | null;
  /** Para entrar con el teléfono: 18095551234 */
  telefono: string | null;
  /** null = sin confirmar */
  correoConfirmadoEn: string | null;
  role: 'admin' | 'assistant';
  roleTitle: string | null;
  /** Rol `assistant`: cuál de los roles de Lalan (null = Recepción) */
  rolPersonal: string | null;
  /** Cumpleaños "MM-DD" y el año si se sabe: Lalan lo recuerda en «Tu día» */
  cumpleMesDia?: string | null;
  cumpleAnio?: number | null;
  active: boolean;
  locationId: string | null;
  debeCambiarClave: boolean;
  createdAt: string;
}

/** Cómo se nombra cada límite en pantalla */
export const NOMBRE_RECURSO: Record<Recurso, string> = {
  mensajesMes: 'Respuestas de Lalan al mes',
  sedes: 'Sedes',
  usuarios: 'Usuarios',
  especialistas: 'Especialistas',
};
export const RECURSOS: Recurso[] = ['mensajesMes', 'sedes', 'usuarios', 'especialistas'];

/** En qué punto está el cupo de mensajes de Lalan este mes (igual que el backend) */
export const NIVEL_MENSAJES = { normal: 'normal', aviso: 'aviso', agotado: 'agotado' } as const;
export type NivelMensajes = typeof NIVEL_MENSAJES[keyof typeof NIVEL_MENSAJES];
