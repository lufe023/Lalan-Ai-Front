import React, { useEffect, useState } from 'react';
import { ActividadCanal } from '../components/canales/ActividadCanal';
import { CostosWhatsapp } from '../components/canales/CostosWhatsapp';
import { PlantillasWhatsapp } from '../components/canales/PlantillasWhatsapp';
import { PerfilWhatsapp } from '../components/canales/PerfilWhatsapp';
import { motion } from 'motion/react';
import {
  Bot,
  MessageCircle,
  Instagram,
  Facebook,
  Sparkles,
  Zap,
  Activity,
  ShieldAlert,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { pedirSeccionAjustes } from '../components/ajustes/MenuAjustes';
import { VerComoTenerlo } from '../components/plan/VerComoTenerlo';

/** Cuántas horas antes va el segundo recordatorio (0 = no se manda) */
const HORAS_RECORDATORIO = [
  { valor: 0, texto: 'No mandar' },
  { valor: 1, texto: '1 hora antes' },
  { valor: 2, texto: '2 horas antes' },
  { valor: 3, texto: '3 horas antes' },
  { valor: 4, texto: '4 horas antes' },
];
import { CommunicationChannel } from '../types';
import { IOSHeader } from '../components/ui/IOSHeader';
import { IOSToggle } from '../components/ui/IOSToggle';
import { PageContent } from '../components/ui/PageContent';
import { ConectarMeta } from '../components/canales/ConectarMeta';
import { SelectorSede } from '../components/ui/SelectorSede';
import { useSedes } from '../hooks/useSedes';
import { NumerosDeConfianza } from '../components/lalan-whatsapp/NumerosDeConfianza';

/** Cuántas notas de voz puede mandar Lalan al día en una sede (de menos a más gasto de voz) */

/** «Según tu horario»: minutos que Lalan espera a que conteste el salón abierto */
const ESPERAS_SEGUN_HORARIO = [5, 10, 15, 30];

export const BotsControlScreen: React.FC = () => {
  const { botConfigs, toggleBotChannel, updateBotMessage, sedeBots, elegirSedeBots, ponerTodasLasSedes, ponerListas, settings, updateSettings, showToast, navigateTo } = useApp();
  const { currentUser } = useAuth();
  const sedes = useSedes();
  const nombreSede = (id: string | null) => sedes.find(x => x.id === id)?.name ?? 'otra sede';
  // La sede que se mira: la elegida o, si no, la principal (la que devuelve el panel)
  const sedeVista = sedeBots || sedes[0]?.id || '';
  const cambiarListas = async (canal: CommunicationChannel, valor: boolean) => {
    try { await ponerListas(canal, valor); }
    catch (e: any) { showToast('No se pudo cambiar', e?.message ?? '', 'warning'); }
  };
  const cambiarTodasLasSedes = async (canal: CommunicationChannel, valor: boolean) => {
    try { await ponerTodasLasSedes(canal, valor); }
    catch (e: any) { showToast('No se pudo cambiar', e?.message ?? '', 'warning'); }
  };

  const [perfilAbierto, setPerfilAbierto] = useState(false);
  const esDireccion = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';

  /* Aviso a la dueña por WhatsApp: se editan en local y se guardan al salir del campo */
  const [nombreAviso, setNombreAviso] = useState(settings.alertContactName ?? '');
  const [telefonoAviso, setTelefonoAviso] = useState(settings.alertPhone ?? '');
  useEffect(() => { setNombreAviso(settings.alertContactName ?? ''); }, [settings.alertContactName]);
  useEffect(() => { setTelefonoAviso(settings.alertPhone ?? ''); }, [settings.alertPhone]);
  const [probandoAviso, setProbandoAviso] = useState(false);
  const probarAviso = async () => {
    setProbandoAviso(true);
    try {
      const r = await api.post<{ hecho: boolean; motivo: string | null }>('/chat/panel/aviso-prueba', {});
      if (r.hecho) showToast('Aviso enviado', 'Revisa el WhatsApp de ese número: debería llegar en unos segundos.', 'success');
      else showToast('No se pudo enviar el aviso', r.motivo ?? 'Revisa la configuración.', 'warning');
    } catch (e: any) {
      showToast('No se pudo enviar el aviso', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    } finally { setProbandoAviso(false); }
  };
  const [instruccionesSalon, setInstruccionesSalon] = useState(settings.aiPromptSalon ?? '');
  useEffect(() => { setInstruccionesSalon(settings.aiPromptSalon ?? ''); }, [settings.aiPromptSalon]);

  /** "hace 5 min", "hace 3 h", "hace 2 días": para ver de un vistazo si el canal está vivo */
  const haceCuanto = (iso: string | null) => {
    if (!iso) return 'todavía no ha respondido';
    const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
    if (min < 1) return 'respondió hace un momento';
    if (min < 60) return `respondió hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `respondió hace ${h} h`;
    return `respondió hace ${Math.round(h / 24)} días`;
  };

  /**
   * La cuenta de Meta de cada canal.
   *
   * Es lo que decide de qué salón es cada mensaje que entra: n8n manda "llegó
   * esto a la cuenta X" y el backend busca aquí de quién es X. Se guarda al
   * salir del campo, no en cada tecla, y si otro salón ya la tiene conectada
   * se deshace y se dice por qué.
   */
  const [cuentas, setCuentas] = useState<Partial<Record<CommunicationChannel, string>>>({});
  useEffect(() => {
    setCuentas(Object.fromEntries(botConfigs.map(b => [b.id, b.channelIdentifier ?? ''])));
  }, [botConfigs]);

  const guardarCuenta = async (canal: CommunicationChannel, actual: string) => {
    const valor = (cuentas[canal] ?? '').trim();
    if (valor === actual) return;
    try {
      await updateBotMessage(canal, 'channelIdentifier', valor);
      showToast(
        valor ? 'Cuenta conectada' : 'Cuenta desconectada',
        valor ? 'Los mensajes de esta cuenta ya llegan a este salón.' : 'Este canal ya no recibe mensajes.',
        'success',
      );
    } catch (e: any) {
      setCuentas(c => ({ ...c, [canal]: actual }));
      showToast('No se pudo conectar la cuenta', e?.message ?? 'Inténtalo de nuevo.', 'warning');
    }
  };

  /** Qué número tiene que pegar la dueña, según el canal: cada uno lo llama distinto */
  const AYUDA_CUENTA: Record<CommunicationChannel, string> = {
    whatsapp: 'Phone number ID — Meta › WhatsApp › Configuración de la API',
    instagram: 'ID de la cuenta profesional de Instagram',
    messenger: 'ID de la página de Facebook',
  };

  /* El nombre y las instrucciones se editan en local y se guardan al salir
     del campo: guardar en cada tecla mandaría una petición por letra */
  const [nombreAgente, setNombreAgente] = useState(settings.aiAgentName);
  const [instrucciones, setInstrucciones] = useState(settings.aiPrompt ?? '');
  useEffect(() => { setNombreAgente(settings.aiAgentName); }, [settings.aiAgentName]);
  useEffect(() => { setInstrucciones(settings.aiPrompt ?? ''); }, [settings.aiPrompt]);
  const agente = settings.aiAgentName || 'la asistente';
  const { tieneModulo, bloqueado, verModulo } = usePlan();
  const conNotasDeVoz = tieneModulo('notas_voz');
  const conRecordatorios = tieneModulo('recordatorios');

  const getChannelIcon = (id: CommunicationChannel) => {
    switch (id) {
      case 'whatsapp':
        return <MessageCircle className="w-5 h-5 text-emerald-500" />;
      case 'instagram':
        return <Instagram className="w-5 h-5 text-pink-500" />;
      case 'messenger':
        return <Facebook className="w-5 h-5 text-blue-500" />;
    }
  };

  return (
    <div id="bots-control-screen" className="flex-1 w-full h-full flex flex-col overflow-hidden">
      <IOSHeader
        title={`${agente} en los chats`}
        subtitle="WhatsApp, Instagram y Messenger"
      />

      <PageContent className="space-y-4">
        {/* Aquí solo se muestra lo que de verdad pasó: cada número sale de la base */}
        <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400 px-1 leading-relaxed">
          Cada canal se enciende por separado. Encendido, {agente} contesta sola; apagado, no le escribe a nadie
          y, si abajo están activas las sugerencias, solo te propone respuestas. Una conversación que {agente} pasa
          a una persona queda en tus manos hasta que se la devuelvas desde el chat.
        </p>

        {esDireccion && <ConectarMeta />}

        {/* Independent Channel Bot Toggles */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
              Interruptores de Automatización por Canal
            </span>
            {esDireccion && (
              <SelectorSede sedes={sedes} value={sedeBots} onChange={s => void elegirSedeBots(s).catch(() => undefined)} />
            )}
          </div>

          {botConfigs.map(bot => (
            <motion.div
              key={bot.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 shadow-xs space-y-3"
            >
              {/* Top Row: Icon, Title & Main Switch */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-neutral-800 flex items-center justify-center">
                    {getChannelIcon(bot.id)}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {bot.name}
                    </h4>
                    <span className="text-[0.6875rem] text-slate-400">
                      {bot.channelIdentifier
                        ? <>{bot.cuentaNombre && <span className="font-semibold text-slate-600 dark:text-neutral-300">{bot.cuentaNombre} · </span>}{haceCuanto(bot.actividad.ultimaRespuesta)}</>
                        : 'sin cuenta conectada'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[0.6875rem] font-extrabold ${
                      bot.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {bot.enabled ? 'ENCENDIDO' : 'APAGADO'}
                  </span>
                  <IOSToggle
                    id={`bot-toggle-${bot.id}`}
                    checked={bot.enabled}
                    onChange={checked => toggleBotChannel(bot.id, checked)}
                    activeColor="#22c55e"
                  />
                </div>
              </div>

              {/* La cuenta de Meta que alimenta este canal: a mano solo el super admin;
                  la dueña usa los botones "Conectar" de arriba */}
              {currentUser?.role === 'super_admin' ? (
              <div className="pt-2 border-t border-slate-100 dark:border-neutral-800/80">
                <label className="block text-[0.6875rem] font-bold uppercase text-slate-400 mb-1">
                  Cuenta de Meta conectada
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cuentas[bot.id] ?? ''}
                  onChange={e => setCuentas(c => ({ ...c, [bot.id]: e.target.value }))}
                  onBlur={() => void guardarCuenta(bot.id, bot.channelIdentifier ?? '')}
                  placeholder="Sin conectar"
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
                <p className="text-[0.6875rem] text-slate-400 mt-1">
                  {bot.cuentaNombre && bot.channelIdentifier ? <span className="font-semibold text-slate-600 dark:text-neutral-300">Es {bot.cuentaNombre} · </span> : null}
                  {AYUDA_CUENTA[bot.id]}
                </p>
              </div>
              ) : !bot.channelIdentifier && (
                <p className="pt-2 border-t border-slate-100 dark:border-neutral-800/80 text-[0.75rem] text-slate-500">
                  Sin conectar: usa el botón de {bot.name} de arriba.
                </p>
              )}

              {/* Varias sedes: un número (o un Instagram) para todas, o uno por sede */}
              {sedes.length > 1 && bot.channelIdentifier && (
                bot.locationId && bot.locationId !== sedeVista ? (
                  <p className="pt-2 border-t border-slate-100 dark:border-neutral-800/80 text-[0.75rem] text-slate-500">
                    Esta sede usa la cuenta de todas las sedes (conectada en {nombreSede(bot.locationId)}).
                  </p>
                ) : esDireccion && (
                  <div className="pt-2 border-t border-slate-100 dark:border-neutral-800/80 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Atiende todas las sedes</div>
                      <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 leading-snug">
                        {bot.todasLasSedes
                          ? `${agente} le pregunta a la clienta en qué sede quiere atenderse, con la dirección de cada una, y agenda en esa.`
                          : 'Apagado: esta cuenta es solo de esta sede. Las demás usan la suya.'}
                      </p>
                    </div>
                    <IOSToggle
                      id={`bot-todas-${bot.id}`}
                      checked={bot.todasLasSedes}
                      onChange={valor => void cambiarTodasLasSedes(bot.id, valor)}
                      activeColor="#22c55e"
                    />
                  </div>
                )
              )}

              {/* Opciones con botones (listas para tocar) o solo texto, por canal */}
              {bot.channelIdentifier && esDireccion && (!bot.locationId || bot.locationId === sedeVista) && (
                <div className="pt-2 border-t border-slate-100 dark:border-neutral-800/80 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Mostrar opciones con botones</div>
                    <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 leading-snug">
                      {!bot.usarListas
                        ? `Apagado: ${agente} conversa sin listas, nombrando las opciones en una frase.`
                        : bot.id === 'whatsapp'
                          ? 'Servicios y sedes llegan en una lista para tocar. Las horas libres van siempre en texto y la clienta escribe la suya.'
                          : 'Aquí no hay botones: servicios y sedes llegan en una lista corta en texto.'}
                    </p>
                  </div>
                  <IOSToggle
                    id={`bot-listas-${bot.id}`}
                    checked={bot.usarListas}
                    onChange={valor => void cambiarListas(bot.id, valor)}
                    activeColor="#22c55e"
                  />
                </div>
              )}

              {/* Lo que hizo, contado de verdad: hoy o los últimos días */}
              <ActividadCanal canal={bot.id} hoy={bot.actividad} alVerChats={() => navigateTo('chats')} sede={bot.locationId} />

              {/* WhatsApp: la foto, el nombre y los datos que ve la clienta al tocar el chat */}
              {bot.id === 'whatsapp' && bot.channelIdentifier && esDireccion && (
                <details className="pt-2 border-t border-slate-100 dark:border-neutral-800/80 group" onToggle={e => setPerfilAbierto(e.currentTarget.open)}>
                  <summary className="text-[0.75rem] font-bold text-slate-700 dark:text-neutral-200 cursor-pointer select-none">
                    Foto, nombre y datos del perfil
                  </summary>
                  <div className="mt-2">
                    {/* Se pide a Meta solo al abrirlo */}
                    {perfilAbierto && <PerfilWhatsapp sede={sedeVista || bot.locationId} />}
                  </div>
                </details>
              )}

              {/* WhatsApp: lo que cobra Meta, apagar lo cobrado y cómo se ven las plantillas */}
              {bot.id === 'whatsapp' && bot.channelIdentifier && esDireccion && (
                <details className="pt-2 border-t border-slate-100 dark:border-neutral-800/80 group">
                  <summary className="text-[0.75rem] font-bold text-slate-700 dark:text-neutral-200 cursor-pointer select-none">
                    Lo que cobra Meta y tus plantillas
                  </summary>
                  <div className="mt-2 space-y-2">
                    <CostosWhatsapp />
                    <PlantillasWhatsapp />
                  </div>
                </details>
              )}
            </motion.div>
          ))}
        </div>

        {/* Global AI Salon Parameters */}
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-purple-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Parámetros de Agendamiento IA
              </h3>
            </div>
            <span className="text-[0.6875rem] font-bold text-purple-600 dark:text-purple-400">
            </span>
          </div>

          {/* Setting 1: Auto Booking */}
          <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-neutral-800/80">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {agente} confirma sola las citas
              </div>
              <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                {settings.aiAutoBooking
                  ? `${agente} agenda y confirma la cita sin esperarte. Te avisa al teléfono.`
                  : `${agente} aparta la cita y tú la confirmas con un toque desde el aviso (teléfono o WhatsApp). La clienta recibe la confirmación al instante.`}
              </div>
            </div>
            <IOSToggle
              id="toggle-auto-booking"
              checked={settings.aiAutoBooking}
              onChange={val => updateSettings({ aiAutoBooking: val })}
              activeColor="#9333ea"
            />
          </div>

          {/* Precios: si la asistente los dice o los deja al salón */}
          <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-neutral-800/80">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Dar precios por chat
              </div>
              <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                {settings.aiDaPrecios === false
                  ? `${agente} no dice ningún precio: responde que el salón lo confirma, y agenda igual.`
                  : `${agente} dice los precios como los configuraste en cada servicio (exacto, «desde» o sin precio).`}
              </div>
            </div>
            <IOSToggle
              id="toggle-da-precios"
              checked={settings.aiDaPrecios !== false}
              onChange={val => updateSettings({ aiDaPrecios: val })}
              activeColor="#9333ea"
            />
          </div>

          {/* Setting 2: Require Deposit */}
          <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-neutral-800/80">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Exigir {settings.depositPercent}% de anticipo
              </div>
              <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                Al agendar, {agente} le dice a la clienta cuánto es el anticipo ({settings.depositPercent}% del total). El porcentaje se cambia en Ajustes.
              </div>
            </div>
            <IOSToggle
              id="toggle-require-deposit"
              checked={settings.requireDeposit}
              onChange={val => updateSettings({ requireDeposit: val })}
              activeColor="#9333ea"
            />
          </div>

          {/* La asistente: cómo se llama */}
          <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80">
            <label className="block text-[0.75rem] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Nombre de la asistente
            </label>
            <input
              type="text"
              value={nombreAgente}
              maxLength={40}
              onChange={e => setNombreAgente(e.target.value)}
              onBlur={() => {
                const limpio = nombreAgente.trim();
                if (!limpio) { setNombreAgente(settings.aiAgentName); return; }   // sin nombre no hay asistente
                if (limpio !== settings.aiAgentName) updateSettings({ aiAgentName: limpio });
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            />
          </div>

          {/* Transición de un salón que ya tenía clientela: Lalan según el horario */}
          <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {agente} según tu horario
                </div>
                <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                  {settings.aiSegunHorario
                    ? `Con el salón cerrado, ${agente} contesta sola. Abierto, deja la respuesta lista y te da ${settings.aiEsperaMin ?? 10} minutos: si contestas tú (aquí o en tu WhatsApp), ella no manda nada. Si no, la manda ella. Los chats que contestaste vuelven a ${agente} cuando cierras.`
                    : `Para empezar poco a poco: tus clientas te siguen hablando a ti mientras trabajas y ${agente} cubre lo que no alcanzas y la noche.`}
                </div>
              </div>
              <IOSToggle
                id="toggle-segun-horario"
                checked={!!settings.aiSegunHorario}
                onChange={val => updateSettings({ aiSegunHorario: val })}
                activeColor="#9333ea"
              />
            </div>
            {settings.aiSegunHorario && (
              <div className="space-y-1.5">
                <div className="text-[0.6875rem] font-bold text-slate-700 dark:text-slate-300">Con el salón abierto, {agente} espera</div>
                <div className="flex gap-1.5" role="group" aria-label={`Minutos que espera ${agente}`}>
                  {ESPERAS_SEGUN_HORARIO.map(n => {
                    const activo = (settings.aiEsperaMin ?? 10) === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={activo}
                        onClick={() => { if (!activo) updateSettings({ aiEsperaMin: n }); }}
                        className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${activo
                          ? 'bg-purple-600 border-purple-600 text-white'
                          : 'bg-slate-100 dark:bg-neutral-800 border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-200'}`}
                      >
                        {n} min
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => { pedirSeccionAjustes('salon'); navigateTo('settings'); }}
                  className="text-[0.6875rem] font-semibold text-[var(--primary)] cursor-pointer"
                >
                  Ver o cambiar el horario del salón
                </button>
              </div>
            )}
          </div>

          {/* Sugerencias con la asistente pausada */}
          <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-neutral-800/80 gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Sugerencias cuando {agente} no atiende
              </div>
              <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                Con un canal apagado o un chat en manos de una persona, {agente} sigue leyendo y te propone
                respuestas. Cada sugerencia consume lo mismo que una respuesta; apagado, {agente} no gasta nada.
              </div>
            </div>
            <IOSToggle
              id="toggle-sugerencias"
              checked={settings.aiSuggestWhenPaused}
              onChange={val => updateSettings({ aiSuggestWhenPaused: val })}
              activeColor="#9333ea"
            />
          </div>

          {/* Nota de voz a quien le habla con nota de voz (WhatsApp). Módulo del plan. */}
          <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                  {!conNotasDeVoz && <Lock className="w-3 h-3 text-amber-600" aria-hidden />}
                  Contestar notas de voz con su voz
                </div>
                <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                  {!conNotasDeVoz
                    ? `Tu plan no lo incluye todavía. ${agente} contesta siempre por escrito.`
                    : settings.aiNotasDeVoz
                      ? `Si una clienta le manda una nota de voz por WhatsApp, ${agente} le contesta con una nota de voz en vez de texto. Los precios, fechas y horas de las citas le llegan también por escrito para que no se le olviden.`
                      : `${agente} contesta siempre por escrito. Enciéndelo para que a quien le habla con notas de voz le conteste con su voz.`}
                </div>
              </div>
              <IOSToggle
                id="toggle-notas-de-voz"
                checked={conNotasDeVoz && !!settings.aiNotasDeVoz}
                disabled={!conNotasDeVoz}
                onChange={val => updateSettings({ aiNotasDeVoz: val })}
                activeColor="#9333ea"
              />
            </div>
            {!conNotasDeVoz && bloqueado('notas_voz') && (
              <button type="button" onClick={() => verModulo('notas_voz')}
                className="min-h-[32px] px-3 rounded-full bg-amber-600 text-white text-[0.6875rem] font-bold inline-flex items-center gap-1 cursor-pointer">
                <Sparkles className="w-3.5 h-3.5" /> Ver cómo tenerlo
              </button>
            )}
          </div>

          {/* Aviso por WhatsApp a la dueña o a quien esté de guardia */}
          <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">Avisarme por WhatsApp</div>
                <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                  Cuando {agente} pase un chat a una persona o agende una cita sin especialista, te llega un WhatsApp
                  (plantilla aprobada por Meta). Es el único mensaje que el sistema manda sin que le escriban.
                </div>
              </div>
              <IOSToggle
                id="toggle-avisos-duena"
                checked={settings.alertsEnabled}
                onChange={val => updateSettings({ alertsEnabled: val })}
                activeColor="#9333ea"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[0.6875rem] font-bold text-slate-500 mb-0.5">Cómo te saluda</label>
                <input
                  type="text"
                  value={nombreAviso}
                  maxLength={40}
                  placeholder="Alanny"
                  onChange={e => setNombreAviso(e.target.value)}
                  onBlur={() => { if (nombreAviso.trim() !== (settings.alertContactName ?? '')) updateSettings({ alertContactName: nombreAviso.trim() || null }); }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
              </div>
              <div>
                <label className="block text-[0.6875rem] font-bold text-slate-500 mb-0.5">WhatsApp, con código de país</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={telefonoAviso}
                  placeholder="584141234567"
                  onChange={e => setTelefonoAviso(e.target.value)}
                  onBlur={() => {
                    const digitos = telefonoAviso.replace(/\D/g, '');
                    if (digitos && (digitos.length < 8 || digitos.length > 15)) {
                      showToast('Número no válido', 'Escríbelo con código de país y solo números: 584141234567.', 'warning');
                      return;
                    }
                    if (digitos !== (settings.alertPhone ?? '')) updateSettings({ alertPhone: digitos || null });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                />
              </div>
            </div>
            {settings.alertsEnabled && (
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-[0.75rem] text-amber-900 dark:text-amber-100">
                <span>
                  <b className="block">Aunque Meta lo cobre</b>
                  Si no le has escrito a {agente} en 24 h, el aviso es una plantilla y Meta la cobra a tu cuenta de WhatsApp.
                  Apagado, solo te avisa por WhatsApp dentro de esas 24 h (gratis); fuera, te llega la notificación de la app.
                </span>
                <IOSToggle id="toggle-avisos-pagados" checked={settings.avisosPagados} onChange={val => updateSettings({ avisosPagados: val })} activeColor="#d97706" />
              </label>
            )}
            <button
              type="button"
              onClick={probarAviso}
              disabled={probandoAviso || !settings.alertPhone}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-[0.75rem] font-bold text-slate-700 dark:text-neutral-200 disabled:opacity-50 cursor-pointer"
            >
              {probandoAviso ? 'Enviando…' : 'Enviar aviso de prueba'}
            </button>
          </div>

          {/* Quién de la administración habla con Lalan por WhatsApp, y de qué sedes */}
          {(currentUser?.role === 'admin' || currentUser?.role === 'super_admin') && sedeVista && <NumerosDeConfianza sede={sedeVista} agente={agente} />}

          {/* Recordatorios de cita a la clienta */}
          <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">Recordatorios de cita</div>
                <div className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                  {conRecordatorios
                    ? `${agente} le recuerda la cita a la clienta por WhatsApp. Si ella contesta que necesita cambiarla, ${agente} la reagenda. Cada recordatorio que sale fuera de una conversación abierta tiene un costo pequeño en Meta.`
                    : <>No están en tu plan. <VerComoTenerlo modulo="recordatorios" /></>}
                </div>
              </div>
              <IOSToggle
                id="toggle-recordatorios"
                checked={conRecordatorios && settings.remindersEnabled}
                disabled={!conRecordatorios}
                onChange={val => updateSettings({ remindersEnabled: val })}
                activeColor="#9333ea"
              />
            </div>
            {conRecordatorios && settings.remindersEnabled && (
              <div className="grid sm:grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800/60 text-[0.75rem] font-semibold text-slate-700 dark:text-neutral-200">
                  <span>El día antes, a la hora de la cita</span>
                  <IOSToggle id="toggle-recordatorio-dia" checked={settings.reminderDayBefore} onChange={val => updateSettings({ reminderDayBefore: val })} activeColor="#9333ea" />
                </label>
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800/60 text-[0.75rem] font-semibold text-slate-700 dark:text-neutral-200">
                  <span>Unas horas antes</span>
                  <select
                    value={settings.reminderHoursBefore}
                    onChange={e => updateSettings({ reminderHoursBefore: Number(e.target.value) })}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.75rem] dark:[color-scheme:dark]"
                  >
                    {HORAS_RECORDATORIO.map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                  </select>
                </label>
                <label className="sm:col-span-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-[0.75rem] text-amber-900 dark:text-amber-100">
                  <span>
                    <b className="block">Aunque Meta lo cobre</b>
                    Si la clienta no ha escrito en 24 h, el recordatorio es una plantilla y Meta la cobra a tu cuenta de WhatsApp.
                    Apagado, solo se le recuerda a quien tiene la conversación abierta (gratis).
                  </span>
                  <IOSToggle id="toggle-recordatorios-pagados" checked={settings.recordatoriosPagados} onChange={val => updateSettings({ recordatoriosPagados: val })} activeColor="#d97706" />
                </label>
              </div>
            )}
          </div>

          {/* Instrucciones para todo el salón (todas las sedes) */}
          {esDireccion && (
            <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80">
              <label className="block text-[0.75rem] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Instrucciones de {agente} para todas las sedes
              </label>
              <textarea
                value={instruccionesSalon}
                maxLength={8000}
                rows={5}
                onChange={e => setInstruccionesSalon(e.target.value)}
                onBlur={() => {
                  const texto = instruccionesSalon.trim();
                  if (texto !== (settings.aiPromptSalon ?? '')) updateSettings({ aiPromptSalon: texto || null });
                }}
                placeholder={`Vacío: ${agente} atiende como siempre. Escribe solo lo particular de tu negocio: lo que no hacen, cómo cobran, qué recomendar…`}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)] resize-y"
              />
              <p className="text-[0.6875rem] text-slate-400 mt-1">
                Se suman a lo que {agente} ya sabe hacer (agendar, dar precios, no inventar): no hace falta explicárselo.
                Valen para todas las sucursales, salvo las que escriban las suyas abajo.
              </p>
            </div>
          )}

          {/* Instrucciones propias de la sede */}
          <div className="py-1.5 border-b border-slate-100 dark:border-neutral-800/80">
            <label className="block text-[0.75rem] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Instrucciones de {agente} solo para esta sede
            </label>
            <textarea
              value={instrucciones}
              maxLength={8000}
              rows={6}
              onChange={e => setInstrucciones(e.target.value)}
              onBlur={() => {
                const texto = instrucciones.trim();
                if (texto !== (settings.aiPrompt ?? '')) updateSettings({ aiPrompt: texto || null });
              }}
              placeholder={settings.aiPromptSalon
                ? 'Vacío: esta sede usa las instrucciones del salón.'
                : `Vacío: ${agente} atiende como siempre. Escribe solo lo particular de esta sede.`}
              className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)] resize-y"
            />
            <p className="text-[0.6875rem] text-slate-400 mt-1 leading-relaxed">
              Puedes usar {'{{agente}}'}, {'{{negocio}}'}, {'{{sede}}'}, {'{{horario}}'},{' '}
              {'{{zona_horaria}}'}, {'{{fecha_actual}}'}, {'{{tono}}'} y {'{{clienta}}'}: se rellenan
              solos con los datos del salón en cada conversación.
            </p>
          </div>

          {/* Setting 3: AI Tone */}
          <div className="pt-1">
            <label className="block text-[0.75rem] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Tono de Personalidad del Bot de Salón
            </label>
            <select
              value={settings.aiTone}
              onChange={e => updateSettings({ aiTone: e.target.value as any })}
              className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-xs text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="friendly_luxury">✨ Amable & Lujoso (Recomendado para Spas)</option>
              <option value="direct_professional">💼 Directo & Profesional</option>
              <option value="chic_casual">💅 Chic & Juvenil</option>
            </select>
          </div>
        </div>
      </PageContent>
    </div>
  );
};
