import React from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './theme/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import { IPhoneFrame } from './components/ui/IPhoneFrame';
import { IOSTabBar } from './components/ui/IOSTabBar';
import { GlobalYouTubePlayer } from './components/ui/GlobalYouTubePlayer';
import { PuenteMusica } from './components/PuenteMusica';
import { SplashScreen } from './screens/SplashScreen';
import { LoginScreen } from './screens/LoginScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { ClientsScreen } from './screens/ClientsScreen';
import { CatalogScreen } from './screens/CatalogScreen';
import { ChatsScreen } from './screens/ChatsScreen';
import { BotsControlScreen } from './screens/BotsControlScreen';
import { InformesScreen } from './screens/InformesScreen';
import { ComprasScreen } from './screens/ComprasScreen';
import { AvisosScreen } from './screens/AvisosScreen';
import { MiActividadScreen } from './screens/MiActividadScreen';
import { RecordatoriosScreen } from './screens/RecordatoriosScreen';
import { RegistroProveedorScreen } from './screens/RegistroProveedorScreen';
import { MiSemanaScreen } from './screens/MiSemanaScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { LoungePlayerScreen } from './screens/LoungePlayerScreen';
import { CajaScreen } from './screens/CajaScreen';
import { SalaScreen } from './screens/SalaScreen';
import { CitasReportScreen } from './screens/CitasReportScreen';
import { ConversionesReportScreen } from './screens/ConversionesReportScreen';
import { PriceListsScreen } from './screens/PriceListsScreen';
import { GananciasScreen } from './screens/GananciasScreen';
import { PantallaTurnos } from './screens/PantallaTurnos';
import { ReproductorSala } from './screens/ReproductorSala';
import { TurnoQrScreen } from './screens/TurnoQrScreen';
import { PedirCancionScreen } from './screens/PedirCancionScreen';
import VitrinaScreen from './screens/VitrinaScreen';
import VitrinaCortaScreen from './screens/VitrinaCortaScreen';
import { direccionCorta } from '../worker/direccion-corta.js';
import { QuioscoScreen } from './screens/QuioscoScreen';
import { AprobarQuiosco } from './components/ajustes/AprobarQuiosco';
import { EspecialistaApp } from './screens/EspecialistaApp';
import { CambiarClaveScreen } from './screens/CambiarClaveScreen';
import { AceptarTerminosScreen } from './screens/AceptarTerminosScreen';
import { ConfirmarCorreoScreen, confirmacionOmitida } from './screens/ConfirmarCorreoScreen';
import { PlanProvider } from './context/PlanContext';
import { SedeActivaProvider } from './context/SedeActivaContext';
import { BarraSoporte } from './components/ui/BarraSoporte';
import { AvisoSoporteDentro } from './components/ui/AvisoSoporteDentro';
import { ConfigurarDosPasosScreen } from './screens/ConfigurarDosPasosScreen';
import { AvisoMensajes } from './components/ui/AvisoMensajes';
import { ChatsFlotantes } from './components/chats/ChatsFlotantes';
import { BotonLalan, PantallaLalan } from './components/lalan/PantallaLalan';
import { GuiaEnCurso } from './components/guias/GuiaEnCurso';
import { Bienvenida } from './components/bienvenida/Bienvenida';
import { AvisoBienvenida } from './components/bienvenida/AvisoBienvenida';
import { RetornoInstagram } from './components/canales/RetornoInstagram';
import { VueltaWhatsapp } from './components/canales/VueltaWhatsapp';
import { useUsoApp } from './hooks/useUsoApp';
import { CalorApp } from './components/plataforma/CalorApp';
import { GrabadorRuta } from './components/guias/GrabadorRuta';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { BuscadorOpciones } from './components/ui/BuscadorOpciones';
import { PWAInstallBanner } from './components/ui/PWAInstallBanner';
import { PedirNotificaciones } from './components/ui/PedirNotificaciones';
import { PWAUpdateNotification } from './components/ui/PWAUpdateNotification';
import { Novedades } from './components/ui/Novedades';
import type { ScreenName } from './context/AppContext';

/** El panel de plataforma abre la app con ?calor=app&pantalla=… para ver su mapa de calor */
const MODO_CALOR = (() => {
  const q = new URLSearchParams(window.location.search);
  return q.get('calor') === 'app' ? { pantalla: q.get('pantalla') || 'dashboard', dispositivo: q.get('dispositivo') || 'pc', desde: q.get('desde') || undefined, negocio: q.get('negocio') || undefined } : null;
})();
/** Plataforma → Lalan → Lo que sabe hacer abre la app con ?grabar=ruta&pantalla=… para grabar un Llévame a clics */
const MODO_GRABAR = (() => {
  const q = new URLSearchParams(window.location.search);
  return q.get('grabar') === 'ruta' ? { pantalla: q.get('pantalla') || 'dashboard' } : null;
})();
import { pantallaRecordada, esAplicacionInstalada } from './utils/pantallaRecordada';
import { conectarComoUsuario, desconectar } from './services/socket';
import { PERMISO_DE_PANTALLA } from './services/permisos';

/* Plataforma es solo para Lalan (super admin y soporte): su código no se
   descarga en el teléfono de cada salón */
const PlataformaScreen = React.lazy(() => import('./screens/PlataformaScreen').then((m) => ({ default: m.PlataformaScreen })));

const CURRENT_YEAR = new Date().getFullYear();

const MainAppContent: React.FC = () => {
  const { currentScreen, showSplash, activeConversationId, navigateTo } = useApp();
  const { isAuthenticated, isLoading, currentUser, puede } = useAuth();
  // Se mide el uso de los salones; no el de Lalan (super admin, soporte) ni el modo mapa de calor
  const medir = isAuthenticated && !MODO_CALOR && !MODO_GRABAR && !currentUser?.soporte && currentUser?.role !== 'super_admin' && currentUser?.role !== 'support' && currentUser?.role !== 'especialista';
  useUsoApp(currentScreen, medir);
  // Solo al entrar: navigateTo cambia con cada pantalla, y si esto corriera
  // otra vez devolvería a la pantalla de arranque en cada toque
  const yaLlevado = React.useRef(false);
  React.useEffect(() => {
    if (!isAuthenticated || yaLlevado.current) return;
    yaLlevado.current = true;
    if (MODO_CALOR) navigateTo(MODO_CALOR.pantalla as ScreenName);
    if (MODO_GRABAR) navigateTo(MODO_GRABAR.pantalla as ScreenName);
  }, [isAuthenticated, navigateTo]);

  /**
   * El socket se ata a la sesión, no al arranque de la aplicación: antes de
   * iniciar sesión no hay token que mandar, y al cerrarla hay que soltarlo o
   * el servidor seguiría empujando avisos a alguien que ya se fue.
   */
  React.useEffect(() => {
    if (isAuthenticated) conectarComoUsuario();
    else desconectar();
    return () => { if (!isAuthenticated) desconectar(); };
  }, [isAuthenticated]);

  /* Una pantalla que la dueña le apagó a la asistente (o la de inicio,
     Métricas, si no ve números) abre la primera que sí puede usar */
  const pantalla: ScreenName = puede(PERMISO_DE_PANTALLA[currentScreen])
    ? currentScreen
    : (['calendar', 'sala', 'chats', 'clients', 'caja'] as ScreenName[]).find((p) => puede(PERMISO_DE_PANTALLA[p])) ?? 'settings';
  React.useEffect(() => { if (pantalla !== currentScreen) navigateTo(pantalla); }, [pantalla, currentScreen, navigateTo]);

  const renderCurrentScreen = () => {
    switch (pantalla) {
      case 'dashboard': return <DashboardScreen key="dashboard" />;
      case 'calendar':  return <CalendarScreen  key="calendar"  />;
      case 'clients':   return <ClientsScreen   key="clients"   />;
      case 'lounge':    return <LoungePlayerScreen key="lounge" />;
      case 'catalog':   return <CatalogScreen   key="catalog"   />;
      case 'chats':     return <ChatsScreen     key="chats"     />;
      case 'bots':      return <BotsControlScreen key="bots"    />;
      case 'settings':  return <SettingsScreen  key="settings"  />;
      case 'caja':      return <CajaScreen      key="caja"      />;
      case 'sala':      return <SalaScreen      key="sala"      />;
      case 'citas-report': return <CitasReportScreen key="citas-report" />;
      case 'conversiones-report': return <ConversionesReportScreen key="conversiones-report" />;
      case 'price-lists': return <PriceListsScreen key="price-lists" />;
      case 'ganancias':   return <GananciasScreen   key="ganancias"   />;
      case 'plataforma':  return <React.Suspense key="plataforma" fallback={null}><PlataformaScreen /></React.Suspense>;
      case 'informes':    return <InformesScreen    key="informes"    />;
      case 'mi-semana':   return <MiSemanaScreen    key="mi-semana"   />;
      case 'compras':     return <ComprasScreen     key="compras"     />;
      case 'avisos':      return <AvisosScreen      key="avisos"      />;
      case 'mi-actividad': return <MiActividadScreen key="mi-actividad" />;
      case 'recordatorios': return <RecordatoriosScreen key="recordatorios" />;
      default:          return <DashboardScreen key="default"   />;
    }
  };

  return (
    <IPhoneFrame>
      {/* ── Splash overlay ─────────────────────────────── */}
      <AnimatePresence>
        {showSplash && (
          <motion.div
            key="splash-overlay"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
            className="absolute inset-0 z-50"
          >
            <SplashScreen />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Session restore loading ─────────────────────── */}
      <AnimatePresence>
        {isLoading && !showSplash && (
          <motion.div
            key="auth-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#09090b] dark:bg-[#09090b] bg-[#f8fafc]"
          >
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-[var(--primary)] animate-spin" />
              <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium tracking-wide">
                Restaurando sesión…
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Offline & PWA helpers ──────────────────────── */}
      <OfflineIndicator />
      {/* La vuelta de Meta al conectar WhatsApp: también sin sesión (la hoja de Meta del iPhone no la tiene) */}
      <VueltaWhatsapp />
      <PWAInstallBanner />
      <PWAUpdateNotification />

      {/* Ya dentro (no en cambiar clave, correo, términos ni 2FA): pedir los avisos del teléfono */}
      {!isLoading && isAuthenticated && !currentUser?.debeCambiarClave && !currentUser?.aceptarTerminos
        && !(currentUser?.configurarDosPasos && !currentUser.soporte)
        && !(currentUser?.confirmarCorreo === 'obligatoria' || (currentUser?.confirmarCorreo === 'opcional' && !confirmacionOmitida(currentUser.id)))
        && <PedirNotificaciones key={currentUser?.id} />}

      {/* ── Login vs Authenticated ──────────────────────── */}
      {!isLoading && (
        isAuthenticated && currentUser?.debeCambiarClave ? (
          <CambiarClaveScreen />
        ) : isAuthenticated && (currentUser?.confirmarCorreo === 'obligatoria'
            || (currentUser?.confirmarCorreo === 'opcional' && !confirmacionOmitida(currentUser.id))) ? (
          <ConfirmarCorreoScreen />
        ) : isAuthenticated && currentUser?.aceptarTerminos ? (
          <AceptarTerminosScreen version={currentUser.aceptarTerminos} />
        ) : isAuthenticated && currentUser?.configurarDosPasos && !currentUser.soporte ? (
          <ConfigurarDosPasosScreen />
        ) : isAuthenticated && currentUser?.role === 'especialista' ? (
          // La especialista tiene su propia app: sus citas, sus servicios y su cuenta
          <EspecialistaApp />
        ) : !isAuthenticated ? (
          <motion.div
            key="login-view"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="flex-1 w-full h-full flex flex-col"
          >
            <LoginScreen />
          </motion.div>
        ) : (
          // On mobile  → flex-col  (sidebar at bottom = tab bar)
          // On desktop → flex-row  (sidebar on left via lg:order-first)
          <div className="flex-1 w-full h-full flex flex-col lg:flex-row overflow-hidden relative">
            {currentUser?.soporte && <BarraSoporte negocio={currentUser.soporte.negocio} soloLectura={currentUser.soporte.soloLectura} />}
            {/* La dueña sabe cuándo alguien de Lalan está dentro de su salón */}
            {currentUser?.role === 'admin' && !currentUser.soporte && <AvisoSoporteDentro />}
            <ChatsFlotantes />
            <RetornoInstagram />
            {/* Escaneó el QR de un quiosco: aprobarlo desde aquí */}
            <AprobarQuiosco />
            <PantallaLalan />
            {/* Ctrl+K: buscar una opción por su nombre y llegar sin recorrer el menú */}
            <BuscadorOpciones />
            {/* "Llévame": la guía paso a paso que dejó Lalan */}
            <GuiaEnCurso />
            {/* La Bienvenida: configurar el salón paso a paso (se abre sola la primera vez) */}
            <Bienvenida />
            {/* Lo nuevo: una muestra y «Llévame» a donde está (una vez por persona) */}
            <Novedades />
            {MODO_GRABAR && currentUser?.role === 'super_admin' && <GrabadorRuta />}
            {MODO_CALOR && currentUser?.role === 'super_admin' && <CalorApp key={currentScreen} {...MODO_CALOR} pantalla={currentScreen} />}

            {/* ── Main content column ── */}
            <div className="flex-1 overflow-hidden flex flex-col relative min-w-0">
              <AvisoMensajes />
              <AvisoBienvenida />

              {/* Screen transitions */}
              <div className="flex-1 overflow-hidden flex flex-col relative">
                {/* Cambiar de pestaña: la pantalla nueva sube y se asienta con resorte
                    ENCIMA de la vieja, que se queda quieta debajo hasta que la nueva
                    la tapa. Así nunca hay un instante en blanco (con mode="wait" la
                    vieja se iba primero y quedaba el hueco) ni la vieja se apaga a
                    medias (se veían las dos pantallas mezcladas). La nueva lleva el
                    fondo de la app para tapar del todo. popLayout saca la vieja del
                    flujo; zIndex 0 la deja debajo. La subida es CSS (entrar-suave):
                    con motion, el iPhone pintaba la pantalla ya puesta y luego la
                    animaba, y eso se veía como parpadeo. */}
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div
                    key={currentScreen}
                    data-pantalla={currentScreen}
                    initial={false}
                    exit={{ zIndex: 0, transition: { duration: 0.3, zIndex: { duration: 0 } } }}
                    style={{ zIndex: 1, ['--entrar-escala' as string]: 0.985 }}
                    className="entrar-suave relative w-full flex-1 min-h-0 flex flex-col bg-[#f8fafc] dark:bg-[#09090b]"
                  >
                    {renderCurrentScreen()}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* La esfera de Lalan, a mano en el teléfono (en la computadora va en el menú) */}
              {!activeConversationId && <BotonLalan />}

              {/* ── Desktop footer (hidden on mobile) ── */}
              <footer id="pie-app" className="hidden lg:flex shrink-0 items-center justify-between px-8 py-2.5 border-t border-slate-200/60 dark:border-neutral-800/60 bg-white/50 dark:bg-neutral-900/50">
                <span className="text-[0.75rem] font-medium text-slate-400 dark:text-neutral-600 tracking-wide">
                  © {CURRENT_YEAR} Gomez Santana Solutions Group SRL
                </span>
                <span className="text-[0.75rem] text-slate-300 dark:text-neutral-700">
                  Lalan AI · Live Assistant for Logistics, Appointments & Networking
                </span>
              </footer>
            </div>

            {/* ── Sidebar / Tab bar (IOSTabBar handles both via lg:order-first) ── */}
            {!activeConversationId && <IOSTabBar />}

            {/* ── Reproductor YouTube persistente (fuera del switch de pantallas) ── */}
            <GlobalYouTubePlayer />
            {/* No pinta nada: conecta el reproductor de ESTE aparato con la
                música de la sede. Va junto al player global porque los dos
                tienen que vivir mientras la sesión viva, no mientras una
                pantalla esté abierta. */}
            <PuenteMusica />
          </div>
        )
      )}
    </IPhoneFrame>
  );
};

/**
 * Cada sesión arranca en limpio.
 *
 * Cerrar sesión no recarga la página: los datos que la app tenía en memoria
 * (comandas abiertas, citas, chats, sede activa…) se quedaban puestos y, al
 * entrar con otra cuenta, el salón nuevo enseñaba cosas del anterior. La
 * llave hace que, al cambiar de persona o de negocio (también al entrar o
 * salir de soporte), todo lo de adentro se monte de nuevo y pida sus datos
 * al servidor con la sesión nueva.
 */
function SesionAparte({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const llave = currentUser ? `${currentUser.id}|${currentUser.soporte?.negocio ?? ''}` : 'sin-sesion';
  return <React.Fragment key={llave}>{children}</React.Fragment>;
}

/**
 * La pantalla de pared, si la URL la pide.
 *
 * Se mira ANTES de montar AuthProvider y AppProvider: el televisor no tiene
 * sesión ni debe tenerla, y montar el contexto entero significaría que la
 * pantalla pública arrastra el estado y las llamadas con token de toda la
 * aplicación. Aquí solo hay un fetch público y nada más.
 *
 * Se usa el hash (#/pantalla/…) y no una ruta normal para que funcione en
 * cualquier hosting estático sin configurar reescrituras.
 */
function tokenDePantalla(): string | null {
  const m = /^#\/pantalla\/([A-Za-z0-9_-]{8,})$/.exec(window.location.hash || '');
  return m ? m[1] : null;
}

/**
 * El reproductor del salón, con el mismo token público y la misma razón de
 * ser: es un aparato que se queda encendido todo el día a la vista de
 * cualquiera. Dejar ahí una sesión abierta es dejar abierta la agenda y la
 * caja en un televisor que nadie supervisa.
 */
function tokenDeReproductor(): string | null {
  const m = /^#\/reproductor\/([A-Za-z0-9_-]{8,})$/.exec(window.location.hash || '');
  return m ? m[1] : null;
}

/**
 * Enlace público para clientas: sugerir canciones para la cola del salón
 * escaneando el QR en la pantalla de turnos.
 */
function tokenDePedirCancion(): string | null {
  const m = /^#\/pedir-cancion\/([A-Za-z0-9_-]{8,})$/.exec(window.location.hash || '');
  return m ? m[1] : null;
}

/** El QR «Registra tu turno» de la pantalla del salón: `#/turno/<código>` */
function codigoDeTurno(): string | null {
  const m = /^#\/turno\/([A-Za-z0-9_-]{20,})$/.exec(window.location.hash || '');
  return m ? m[1] : null;
}

/** La Vitrina pública de una sede (#/v/:slug): donde las clientas reservan solas */
function slugDeVitrina(): string | null {
  const m = /^#\/v\/([a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?)\/?$/.exec(window.location.hash || '');
  return m ? m[1] : null;
}

/** La Vitrina por su dirección corta (/<salón>, /<salón>/<sede> o /<salón>/<sede>/<servicio>), fuera de /app/ */
function direccionDeVitrina(): { nombre: string; sede: string | null; item: string | null } | null {
  const ruta = window.location.pathname;
  if (ruta === '/app' || ruta.startsWith('/app/')) return null;
  return direccionCorta(ruta);
}

/** Donde un distribuidor se anota en la lista de proveedores de Lalan (#/proveedores) */
function esRegistroProveedor(): boolean {
  return /^#\/proveedores\/?$/.test(window.location.hash || '');
}

/** El quiosco de la entrada (#/quiosco): su token vive en el aparato, no en la URL */
function esQuiosco(): boolean {
  return /^#\/quiosco(\/[A-Za-z0-9_-]*)?$/.test(window.location.hash || '');
}

export default function App() {
  // Se lee una vez y se escucha el cambio de hash: si alguien pega la URL de
  // la pantalla en la misma pestaña, cambia sin recargar.
  /**
   * La aplicación instalada arranca sin la parte del `#`.
   *
   * El manifiesto tiene una sola dirección de arranque para todo el sistema
   * y no puede llevar dentro el token de una sede, así que el televisor
   * instalado abriría la pantalla de login. Si esta ventana es la aplicación
   * instalada y este aparato ya había abierto una pantalla pública, se
   * vuelve a ella y se corrige la dirección.
   */
  React.useEffect(() => {
    if (window.location.hash) return;
    if (!esAplicacionInstalada()) return;
    const r = pantallaRecordada();
    if (r) window.location.hash = `#/${r.tipo}/${r.token}`;
  }, []);

  const [tokenPantalla, setTokenPantalla] = React.useState<string | null>(tokenDePantalla);
  const [tokenReproductor, setTokenReproductor] = React.useState<string | null>(tokenDeReproductor);
  const [tokenPedirCancion, setTokenPedirCancion] = React.useState<string | null>(tokenDePedirCancion);
  const [codigoTurno, setCodigoTurno] = React.useState<string | null>(codigoDeTurno);
  const [quiosco, setQuiosco] = React.useState<boolean>(esQuiosco);
  const [registroProveedor, setRegistroProveedor] = React.useState<boolean>(esRegistroProveedor);
  const [slugVitrina, setSlugVitrina] = React.useState<string | null>(slugDeVitrina);
  const [vitrinaCorta, setVitrinaCorta] = React.useState(direccionDeVitrina);

  /*
   * La Vitrina, el registro de proveedores y "pide tu canción" se desplazan
   * con la página entera, no dentro del marco de la app. En el iPhone con la
   * app instalada, la página está fija (alto de la pantalla, sin desplazarse)
   * para que el marco no se corra; aquí eso dejaba la Vitrina sin poder bajar
   * con el dedo. Con esta marca la página vuelve a desplazarse normal.
   */
  const paginaSuelta = !tokenPantalla && !tokenReproductor && !quiosco
    && !!(vitrinaCorta || slugVitrina || registroProveedor || tokenPedirCancion || codigoTurno);
  React.useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.classList.toggle('pagina-suelta', paginaSuelta);
    return () => { raiz.classList.remove('pagina-suelta'); };
  }, [paginaSuelta]);

  React.useEffect(() => {
    const alCambiar = () => {
      setTokenPantalla(tokenDePantalla());
      setTokenReproductor(tokenDeReproductor());
      setTokenPedirCancion(tokenDePedirCancion());
      setCodigoTurno(codigoDeTurno());
      setQuiosco(esQuiosco());
      setRegistroProveedor(esRegistroProveedor());
      setSlugVitrina(slugDeVitrina());
    };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  // La Vitrina corta cambia de sede con la dirección (elegir sede, atrás)
  React.useEffect(() => {
    const alCambiar = () => setVitrinaCorta(direccionDeVitrina());
    window.addEventListener('popstate', alCambiar);
    return () => window.removeEventListener('popstate', alCambiar);
  }, []);

  if (tokenPantalla) {
    return (
      <ThemeProvider>
        <PantallaTurnos token={tokenPantalla} />
      </ThemeProvider>
    );
  }

  if (tokenReproductor) {
    return (
      <ThemeProvider>
        <ReproductorSala token={tokenReproductor} />
      </ThemeProvider>
    );
  }

  if (registroProveedor) {
    return (
      <ThemeProvider>
        <RegistroProveedorScreen />
      </ThemeProvider>
    );
  }

  if (quiosco) {
    return (
      <ThemeProvider>
        <MotionConfig reducedMotion="user">
          <QuioscoScreen />
        </MotionConfig>
      </ThemeProvider>
    );
  }

  if (vitrinaCorta) {
    return (
      <MotionConfig reducedMotion="user">
        <VitrinaCortaScreen nombre={vitrinaCorta.nombre} sede={vitrinaCorta.sede} item={vitrinaCorta.item} />
      </MotionConfig>
    );
  }

  if (slugVitrina) {
    return (
      <MotionConfig reducedMotion="user">
        <VitrinaScreen slug={slugVitrina} />
      </MotionConfig>
    );
  }

  if (codigoTurno) {
    return (
      <ThemeProvider>
        <TurnoQrScreen codigo={codigoTurno} key={codigoTurno} />
      </ThemeProvider>
    );
  }

  if (tokenPedirCancion) {
    return (
      <ThemeProvider>
        <PedirCancionScreen token={tokenPedirCancion} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <AuthProvider>
        <SesionAparte>
        <PlanProvider>
        <SedeActivaProvider>
        <AppProvider>
          {/* Quien pidió "reducir movimiento" en su teléfono ve las cosas cambiar sin deslizarse */}
          <MotionConfig reducedMotion="user">
            <MainAppContent />
          </MotionConfig>
        </AppProvider>
        </SedeActivaProvider>
        </PlanProvider>
        </SesionAparte>
      </AuthProvider>
    </ThemeProvider>
  );
}
