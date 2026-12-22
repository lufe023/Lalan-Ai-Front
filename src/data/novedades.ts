import type { ScreenName } from '../context/AppContext';

/**
 * Lo nuevo de Lalan, para que cada persona lo descubra sin buscarlo.
 *
 * Al entrar sale una ventana con una muestra (la foto) y «Llévame», que la
 * lleva a la pantalla donde está lo nuevo. Sale una sola vez por persona y
 * solo a quien puede usar esa pantalla (el permiso de la pantalla manda).
 *
 * Cada función que cambia lo que la dueña ve trae su novedad aquí: la más
 * nueva arriba, con su foto en public/novedades/ (la de PC y la del teléfono).
 */
export interface Novedad {
  /** Fijo para siempre: con él se recuerda que ya la vio */
  id: string;
  /** Cuándo salió (YYYY-MM-DD): pasados DIAS_NOVEDAD ya no se enseña */
  fecha: string;
  titulo: string;
  texto: string;
  /** Lo que puede hacer ahí, en pocas palabras */
  puntos?: string[];
  /** La muestra: en la computadora y en el teléfono */
  imagen: { pc: string; movil?: string; alt: string };
  /** A dónde lleva «Llévame» */
  pantalla: ScreenName;
  /** El texto del botón; «Llévame» si no se dice */
  boton?: string;
  /** Lo que hay que dejar listo antes de llegar (por ejemplo, abrir la vista nueva) */
  preparar?: () => void;
}

/** Cuántos días se enseña una novedad después de salir */
export const DIAS_NOVEDAD = 30;

export const NOVEDADES: Novedad[] = [
  {
    id: 'atender-sin-cita',
    fecha: '2026-12-22',
    titulo: 'Atiende a quien llega sin cita',
    texto: 'En la Agenda y en la Sala, toca «Atender sin cita»: quién es, a qué viene y listo. Ya no hay que inventarle una cita.',
    puntos: [
      '«Se sienta ya»: queda en la Agenda en atención y su comanda abierta',
      '«Darle turno»: entra en la fila y la llamas cuando le toque',
      'La visita queda guardada en su ficha y sale en tus reportes',
    ],
    imagen: { pc: '/novedades/sin-cita-pc.webp', movil: '/novedades/sin-cita-movil.webp', alt: 'La ventana «Atender sin cita» con la clienta, el servicio y los botones «Darle turno» y «Se sienta ya»' },
    pantalla: 'calendar',
    boton: 'Llévame a la Agenda',
  },
  {
    id: 'registra-tu-turno',
    fecha: '2026-12-22',
    titulo: 'Tus clientas toman su turno solas',
    texto: 'Pon «Registra tu turno» en la pantalla del salón: quien llega escanea el código y toma su turno desde su teléfono.',
    puntos: [
      'Sirve con cita y sin cita',
      'Su teléfono le dice cuántas van antes y le avisa cuando la llamas',
      'El código cambia solo, para que nadie tome turnos sin estar en el salón',
      'Agrégalo en Ajustes, en la Pantalla de Turnos',
    ],
    imagen: { pc: '/novedades/registra-turno-pc.webp', movil: '/novedades/registra-turno-movil.webp', alt: 'La pantalla del salón con el código «Registra tu turno» y los turnos en espera' },
    pantalla: 'settings',
    boton: 'Llévame a ponerlo',
    preparar: () => { try { sessionStorage.setItem('lalan_ajustes_seccion', 'sala'); } catch { /* sin almacenamiento */ } },
  },
  {
    id: 'chat-que-empezaste-tu',
    fecha: '2026-12-12',
    titulo: 'Lalan no se mete en tus charlas',
    texto: 'Si le escribes tú primero a alguien desde tu WhatsApp Business, ese chat es tuyo: Lalan no le contesta.',
    puntos: [
      'Aunque esa persona no esté en tus contactos',
      'En el chat te sale «Que Lalan lo atienda» si quieres que ella siga',
      'O «Encargarle algo»: le dices qué responder y ella se encarga',
      'Sin abrir Lalan: escribe en ese chat «/lalan encárgate», «/lalan» y lo que quieras que haga, o «/lalan apágate»',
    ],
    imagen: { pc: '/novedades/chat-empezaste-tu-pc.webp', movil: '/novedades/chat-empezaste-tu-movil.webp', alt: 'Un chat que empezó la dueña con el aviso «Este chat lo empezaste tú desde tu WhatsApp» y el botón «Que Lalan lo atienda»' },
    pantalla: 'chats',
    boton: 'Llévame a los chats',
  },
  {
    id: 'lalan-segun-horario',
    fecha: '2026-12-07',
    titulo: 'Lalan según tu horario',
    texto: 'Tus clientas te siguen hablando a ti mientras trabajas. Lalan cubre lo que no alcanzas y la noche.',
    puntos: [
      'Con el salón cerrado, Lalan contesta sola',
      'Abierto, deja la respuesta lista y te da unos minutos para contestar tú',
      'Si contestas tú (en Lalan o en tu WhatsApp), ella no manda nada',
    ],
    imagen: { pc: '/novedades/segun-horario-pc.webp', movil: '/novedades/segun-horario-movil.webp', alt: 'El interruptor «Lalan según tu horario» y una respuesta lista que Lalan manda sola si nadie contesta' },
    pantalla: 'bots',
    boton: 'Llévame a encenderlo',
  },
  {
    id: 'agenda-mover-citas',
    fecha: '2026-12-03',
    titulo: 'Mueve las citas arrastrándolas',
    texto: 'En la Agenda como calendario, toca «Mover citas» y arrastra una cita a otra hora, otro día u otra especialista.',
    puntos: [
      'Antes de guardar te dice si esa especialista ya tiene a alguien o no viene ese día',
      'A la especialista le llega el aviso del cambio',
      'Una cita que pasó sin atenderse la mueves a una hora que venga',
    ],
    imagen: { pc: '/novedades/agenda-mover-pc.webp', movil: '/novedades/agenda-mover-movil.webp', alt: 'Una cita arrastrada a otra especialista en la Agenda' },
    pantalla: 'calendar',
    boton: 'Llévame a la Agenda',
    preparar: () => {
      try { localStorage.setItem('lalan.agenda.vista', 'calendario'); } catch { /* sin almacenamiento: abre en lista */ }
      window.dispatchEvent(new Event('lalan:agenda-vista'));
    },
  },
  {
    id: 'agenda-calendario',
    fecha: '2026-12-03',
    titulo: 'Tu agenda, ahora como calendario',
    texto: 'Mira el día, 3 días o la semana entera de un vistazo, con cada cita del color de su especialista.',
    puntos: [
      'Toca una cita y ves su detalle y la ficha de la clienta',
      'Toca un hueco y la cita nueva sale con el día, la hora y la especialista',
      'En «Día», una columna por especialista',
    ],
    imagen: { pc: '/novedades/agenda-calendario-pc.webp', movil: '/novedades/agenda-calendario-movil.webp', alt: 'La Agenda como calendario de la semana' },
    pantalla: 'calendar',
    boton: 'Llévame a la Agenda',
    // La Agenda abre en la vista calendario (lo mismo que tocar «Calendario» arriba)
    preparar: () => {
      try { localStorage.setItem('lalan.agenda.vista', 'calendario'); } catch { /* sin almacenamiento: abre en lista */ }
      // Si la Agenda ya está abierta, cambia sola
      window.dispatchEvent(new Event('lalan:agenda-vista'));
    },
  },
];
