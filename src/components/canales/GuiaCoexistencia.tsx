import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronRight, LifeBuoy, Monitor, OctagonX, Smartphone } from 'lucide-react';
import { IOSModal } from '../ui/IOSModal';
import { useLineaSoporte } from '../../services/lineaSoporte';

/**
 * Conectar el número que la dueña ya usa en la app WhatsApp Business
 * (coexistencia), sin perder una hora. Antes de abrir Meta:
 *  1. «Antes de empezar»: lo que hace que Meta no ofrezca su app (número recién
 *     pasado de WhatsApp normal, Facebook recién creado: le pasó a Endy, 25 nov).
 *  2. «Lo que vas a ver en Meta»: cada pantalla, y la que NO debe seguir
 *     («Agregar un número nuevo» con código por SMS saca su número de la app).
 * Si Meta no le ofrece su app («trabada»), no es culpa de ella: un toque y el
 * equipo de Lalan lo hace con ella.
 *
 * Las pantallas de Meta no son nuestras: se describen por lo que piden, con
 * «palabras parecidas», porque Meta cambia los textos.
 */
export type PasoGuia = 'antes' | 'meta' | 'trabada';

const REVISAR: { titulo: string; detalle: string }[] = [
  {
    titulo: 'Tu número está en WhatsApp Business, no en WhatsApp normal',
    detalle: 'Es la app con el maletín. Si te pasaste hoy desde WhatsApp normal, espera unos días usándola: Meta puede bloquear un número recién pasado.',
  },
  {
    titulo: 'La app WhatsApp Business está actualizada',
    detalle: 'Revísalo en la App Store o en Play Store antes de empezar.',
  },
  {
    titulo: 'Vas a entrar con tu propio Facebook, uno que ya tenías',
    detalle: 'No crees un Facebook nuevo hoy para esto: Meta desconfía de las cuentas recién creadas y puede bloquear el negocio.',
  },
  {
    titulo: 'Tienes tu teléfono a mano con WhatsApp Business abierto',
    detalle: 'Al final Meta te pide confirmar desde esa app.',
  },
];

/** Lo que va a ver en Meta, en orden. «sí» es lo que toca; «no» lo que nunca debe tocar */
const PANTALLAS: { titulo: string; pide: string; si: string; no?: string }[] = [
  { titulo: 'Entrar con Facebook', pide: 'Meta te pide entrar y aceptar que Lalan trabaje con tu WhatsApp.', si: 'Entra con tu Facebook y toca Continuar.' },
  { titulo: 'Tu portafolio comercial', pide: 'Te pregunta para qué negocio es.', si: 'Elige el de tu salón o crea uno con el nombre del salón.', no: 'Uno viejo de prueba o de otra persona.' },
  { titulo: 'Tu número de WhatsApp', pide: 'Te deja elegir entre conectar tu app WhatsApp Business o poner un número nuevo (con palabras parecidas).', si: 'Conectar tu app WhatsApp Business existente.', no: 'Agregar un número nuevo.' },
  { titulo: 'Confirmar en tu teléfono', pide: 'Escribes tu número y Meta te pide confirmarlo desde la app WhatsApp Business.', si: 'Sigue los pasos que salen en la app: escanear el código QR de la pantalla o aceptar el mensaje.' },
  { titulo: 'Compartir tus chats', pide: 'La app te pregunta si compartes tus chats.', si: 'Compartir. Así Lalan conoce a tus clientas de los últimos 6 meses.' },
];

export const GuiaCoexistencia: React.FC<{
  paso: PasoGuia | null;
  nombreSalon?: string;
  onCerrar: () => void;
  onPaso: (p: PasoGuia) => void;
  onAbrirMeta: () => void;
}> = ({ paso, nombreSalon, onCerrar, onPaso, onAbrirMeta }) => {
  const soporte = useLineaSoporte();
  const [marcadas, setMarcadas] = useState<boolean[]>(() => REVISAR.map(() => false));
  useEffect(() => { if (paso === 'antes') setMarcadas(REVISAR.map(() => false)); }, [paso]);
  // En el teléfono el QR de la pantalla no se puede escanear con el mismo teléfono
  const enTelefono = !!window.matchMedia?.('(pointer: coarse)').matches;
  const todas = marcadas.every(Boolean);

  const ayuda = soporte.wa(`Hola, quiero que me ayuden a conectar mi WhatsApp Business a Lalan${nombreSalon ? ` (salón ${nombreSalon})` : ''}. ${paso === 'trabada' ? 'Se cerró Meta sin conectar mi app.' : ''}`.trim());
  const BotonAyuda = ({ texto }: { texto: string }) => (
    <a href={ayuda} target="_blank" rel="noopener" data-medir="Coexistencia: pedir ayuda"
      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 text-xs font-bold text-slate-700 dark:text-neutral-200 hover:border-[var(--primary)] cursor-pointer">
      <LifeBuoy className="w-4 h-4 text-[var(--primary)]" /> {texto}
    </a>
  );

  const titulo = paso === 'antes' ? 'Antes de empezar' : paso === 'meta' ? 'Lo que vas a ver en Meta' : 'Se cerró Meta sin conectar';
  const subtitulo = paso === 'antes' ? 'Paso 1 de 2 · 1 minuto' : paso === 'meta' ? 'Paso 2 de 2 · unos 4 minutos' : 'Tu WhatsApp sigue igual que antes';

  return (
    <IOSModal isOpen={!!paso} onClose={onCerrar} title={titulo} subtitle={subtitulo} fixedHeight={false}>
      {paso === 'antes' && (
        <div className="space-y-3 p-1" data-guia="coexistencia-antes">
          {enTelefono && (
            <div className="flex gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[0.75rem] text-amber-900 dark:text-amber-200">
              <Monitor className="w-4 h-4 shrink-0 mt-0.5" />
              <span><b>Mejor desde una computadora.</b> Meta puede mostrarte un código QR para escanear con este mismo teléfono, y desde aquí no se puede. Abre Lalan en una computadora y ten el teléfono a mano.</span>
            </div>
          )}
          <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">Toca cada una cuando la tengas lista. Esto evita que Meta te rechace o te bloquee el número.</p>
          {REVISAR.map((r, i) => (
            <button key={r.titulo} type="button" aria-pressed={marcadas[i]}
              onClick={() => setMarcadas((m) => m.map((v, j) => (j === i ? !v : v)))}
              className={`w-full flex gap-3 text-left p-3 rounded-xl border cursor-pointer transition ${marcadas[i] ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40' : 'border-slate-200 dark:border-neutral-700 hover:border-[var(--primary)]'}`}>
              <span className={`w-5 h-5 mt-0.5 rounded-full shrink-0 flex items-center justify-center border ${marcadas[i] ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 dark:border-neutral-600'}`}>
                {marcadas[i] && <Check className="w-3.5 h-3.5" />}
              </span>
              <span className="min-w-0">
                <b className="text-sm block text-slate-900 dark:text-white">{r.titulo}</b>
                <span className="text-[0.75rem] text-slate-500 dark:text-neutral-400">{r.detalle}</span>
              </span>
            </button>
          ))}
          <button type="button" disabled={!todas} onClick={() => onPaso('meta')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#25D366] text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
            {todas ? 'Todo listo, sigamos' : `Faltan ${marcadas.filter((m) => !m).length}`} <ChevronRight className="w-4 h-4" />
          </button>
          <BotonAyuda texto="Prefiero que el equipo de Lalan lo haga conmigo" />
        </div>
      )}

      {paso === 'meta' && (
        <div className="space-y-3 p-1" data-guia="coexistencia-meta">
          <ol className="space-y-2">
            {PANTALLAS.map((p, i) => (
              <li key={p.titulo} className="p-3 rounded-xl border border-slate-200 dark:border-neutral-700">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[0.6875rem] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                  <b className="text-sm text-slate-900 dark:text-white">{p.titulo}</b>
                </div>
                <p className="mt-1 text-[0.75rem] text-slate-500 dark:text-neutral-400">{p.pide}</p>
                <p className="mt-1.5 flex gap-1.5 text-[0.75rem] text-emerald-800 dark:text-emerald-300"><Check className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span><b>Toca:</b> {p.si}</span></p>
                {p.no && <p className="mt-1 flex gap-1.5 text-[0.75rem] text-rose-700 dark:text-rose-300"><OctagonX className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span><b>Nunca:</b> {p.no}</span></p>}
              </li>
            ))}
          </ol>
          <div className="flex gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[0.75rem] text-rose-900 dark:text-rose-200" role="alert">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span><b>Si Meta solo te deja agregar un número o te pide un código por SMS o llamada, no pongas ningún código.</b> Cierra la ventana de Meta. Ese camino saca tu número de la app WhatsApp Business. Lalan te dice qué hacer después.</span>
          </div>
          <button type="button" onClick={onAbrirMeta}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#25D366] text-white cursor-pointer active:scale-[0.98] transition">
            <Smartphone className="w-4 h-4" /> Abrir Meta
          </button>
        </div>
      )}

      {paso === 'trabada' && (
        <div className="space-y-3 p-1" data-guia="coexistencia-trabada">
          <p className="text-[0.8125rem] text-slate-700 dark:text-neutral-200">
            Si la cerraste porque Meta solo te dejó agregar un número nuevo: es Meta quien decide no ofrecer tu app WhatsApp Business. Lalan no puede saltar esa pantalla.
          </p>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800/60 text-[0.75rem] text-slate-600 dark:text-neutral-300 space-y-1">
            <b className="block text-slate-900 dark:text-white">Si pusiste un código</b>
            Abre WhatsApp Business en tu teléfono. Si funciona normal, no pasó nada. Si te sacó de la app, no intentes más: escríbele al equipo de Lalan, que primero hay que liberar el número en Meta.
          </div>
          <BotonAyuda texto="Que el equipo de Lalan lo haga conmigo" />
          <button type="button" onClick={() => onPaso('antes')}
            className="w-full px-3 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer">
            Intentar otra vez
          </button>
        </div>
      )}
    </IOSModal>
  );
};
