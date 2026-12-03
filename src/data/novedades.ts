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
