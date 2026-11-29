import React, { useState } from 'react';
import { BotonAtras } from './BotonAtras';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sun,
  Moon,
  Sparkles,
  ShieldCheck,
  UserCheck,
  Headphones,
  RotateCcw,
  LogOut,
  Palette,
  User,
  MapPin,
  ChevronDown,
  Search,
  Activity,
  BellRing,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AyudaSoporte } from './AyudaSoporte';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../theme/ThemeContext';
import { UserRole } from '../../types';
import { ThemeCustomizerModal } from './ThemeCustomizerModal';
import { ListaSedes, useNombreSede } from './ListaSedes';
import { abrirBuscador } from './BuscadorOpciones';
import { CampanaAvisos } from '../avisos/CampanaAvisos';

interface IOSHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  largeTitle?: boolean;
}

export const IOSHeader: React.FC<IOSHeaderProps> = ({
  title,
  subtitle,
  showBack = false,
  onBack,
  rightAction,
  largeTitle = true,
}) => {
  const { currentUser, logout } = useAuth();
  const { triggerSplash, navigateTo } = useApp();
  const { isDark, setThemeMode } = useTheme();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const nombreSede = useNombreSede();

  const getRoleIcon = (role?: UserRole) => {
    switch (role) {
      case 'admin':     return <ShieldCheck className="w-3.5 h-3.5 text-rose-500" />;
      case 'assistant': return <UserCheck   className="w-3.5 h-3.5 text-sky-500"  />;
      case 'support':   return <Headphones  className="w-3.5 h-3.5 text-purple-500" />;
      case 'super_admin': return <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />;
      default:          return <Sparkles    className="w-3.5 h-3.5 text-amber-500" />;
    }
  };

  const roleLabel: Record<UserRole, string> = {
    admin:     'Administradora',
    assistant: 'Asistente',
    support:   'Soporte',
    super_admin: 'Super admin',
    especialista: 'Especialista',
  };

  return (
    <header
      id="ios-navigation-header"
      className="relative w-full shrink-0 z-30 pb-2 px-4 select-none pt-safe-header"
      style={{ paddingTop: 'var(--header-safe-pt, max(calc(env(safe-area-inset-top, 0px) + 8px), 52px))' }}
    >
      <div className="flex items-center justify-between min-h-[40px]">
        {showBack ? (
          <BotonAtras id="ios-header-back-btn" onVolver={() => onBack?.()} activo={!!onBack} />
        ) : (
          <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-2">
            <div className="w-2 h-2 rounded-full bg-[var(--primary)] shrink-0" />
            {/* En el teléfono, con varias sedes, el espacio es para el nombre de la sede */}
            <span className={`text-xs font-bold tracking-tight text-slate-800 dark:text-neutral-200 whitespace-nowrap shrink-0 ${nombreSede ? 'hidden sm:inline' : ''}`}>Lalan AI</span>
            <span className="text-[0.6875rem] text-slate-400 font-normal hidden sm:inline whitespace-nowrap shrink-0">
              • {currentUser?.roleTitle || currentUser?.rolNombre || 'Asistente'}
            </span>
            {/* En qué sede se está: a la vista siempre, y un toque abre el cambio de sede */}
            {nombreSede && (
              <button
                type="button"
                onClick={() => setShowUserMenu(true)}
                className="ml-1 min-w-0 flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] text-[0.6875rem] font-bold cursor-pointer sm:max-w-[180px]"
                title="Cambiar de sede"
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{nombreSede}</span>
                <ChevronDown className="w-3 h-3 shrink-0" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 [&>*]:shrink-0">
          {/* Lo de cada pantalla (el selector de sedes, sobre todo) se encoge en el
              teléfono para que los iconos de siempre no se salgan de la pantalla */}
          {rightAction && (
            <div className="!shrink min-w-0 flex items-center [&_div]:min-w-0 [&_button]:shrink-0 [&_select]:shrink [&_select]:min-w-[3.75rem] [&_select]:max-w-[8.5rem] sm:[&_select]:max-w-[14rem] [&_select]:truncate">
              {rightAction}
            </div>
          )}

          {/* Buscar una opción: en el teléfono no hay Ctrl+K (en la computadora va en el menú).
              La especialista no tiene menú que buscar */}
          {currentUser?.role !== 'especialista' && <button
            type="button"
            onClick={abrirBuscador}
            data-medir="Abrir buscador"
            className="lg:hidden w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-neutral-800/80 text-slate-600 dark:text-neutral-300 hover:text-[var(--primary)] transition ios-touch cursor-pointer shadow-2xs"
            title="Buscar opción"
            aria-label="Buscar opción"
          >
            <Search className="w-4 h-4" />
          </button>}

          {/* Dark / Light toggle */}
          <button
            id="ios-header-theme-toggle"
            onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-neutral-800/80 text-slate-600 dark:text-neutral-300 hover:text-[var(--primary)] transition ios-touch cursor-pointer shadow-2xs"
            title="Cambiar tema"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />}
          </button>

          {/* Theme palette */}
          <button
            id="ios-header-palette-button"
            onClick={() => setShowThemeModal(true)}
            /* En el teléfono no cabe junto a la campana: los colores están en Ajustes → Apariencia */
            className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center bg-slate-100 dark:bg-neutral-800/80 text-slate-600 dark:text-neutral-300 hover:text-[var(--primary)] transition ios-touch cursor-pointer shadow-2xs"
            title="Personalizar Tema & Colores"
          >
            <Palette className="w-4 h-4" />
          </button>

          {/* La campana: avisos sin leer, junto a la foto */}
          {currentUser && <CampanaAvisos />}

          {/* User avatar + menu */}
          {currentUser && (
            <div className="relative">
              <button
                id="ios-user-badge-button"
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="w-8 h-8 rounded-full overflow-hidden border border-slate-300/80 dark:border-neutral-700/80 ios-touch cursor-pointer shadow-2xs hover:scale-105 transition"
                title={`${currentUser.name} — ${currentUser.roleTitle}`}
              >
                {currentUser.avatar ? (
                  <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[var(--primary)] text-white">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </button>

              <AnimatePresence>
                {showUserMenu && (
                  <motion.div
                    id="user-menu-dropdown"
                    initial={{ opacity: 0, scale: 0.9, y: 5 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 5 }}
                    className="absolute right-0 top-9 w-72 max-w-[calc(100vw-2rem)] p-2 rounded-2xl glass-ios shadow-2xl z-50 border border-slate-200/80 dark:border-neutral-700/80"
                  >
                    {/* Profile card */}
                    <div className="flex items-center gap-2.5 px-2 py-2 mb-1">
                      <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border border-slate-200 dark:border-neutral-700">
                        {currentUser.avatar ? (
                          <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[var(--primary)] text-white">
                            <User className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{currentUser.name}</div>
                        <div className="flex items-center gap-1 mt-0.5">
                          {getRoleIcon(currentUser.role)}
                          <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                            {currentUser.roleTitle || roleLabel[currentUser.role] || currentUser.role}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Cambiar de sede: el control principal de las sedes */}
                    {nombreSede && (
                      <div className="border-t border-slate-200 dark:border-neutral-800 pt-1.5 mt-0.5 mb-1 max-h-[min(50vh,calc(100dvh-18rem))] overflow-y-auto">
                        <ListaSedes alElegir={() => setShowUserMenu(false)} />
                      </div>
                    )}

                    {/* Recordatorios y encargos del equipo */}
                    {currentUser.role !== 'especialista' && (
                      <button
                        type="button"
                        onClick={() => { setShowUserMenu(false); navigateTo('recordatorios'); }}
                        className="w-full min-h-[44px] flex items-center gap-2 px-2 rounded-lg text-[0.8125rem] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 border-t border-slate-200 dark:border-neutral-800 transition cursor-pointer"
                      >
                        <BellRing className="w-4 h-4 text-[var(--primary)]" />
                        <span>Recordatorios y encargos</span>
                      </button>
                    )}

                    {/* Lo que hizo en Lalan (la dueña, también lo de su equipo) */}
                    {currentUser.role !== 'especialista' && (
                      <button
                        type="button"
                        onClick={() => { setShowUserMenu(false); navigateTo('mi-actividad'); }}
                        className="w-full min-h-[44px] flex items-center gap-2 px-2 rounded-lg text-[0.8125rem] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 border-t border-slate-200 dark:border-neutral-800 transition cursor-pointer"
                      >
                        <Activity className="w-4 h-4 text-[var(--primary)]" />
                        <span>Mi actividad</span>
                      </button>
                    )}

                    {/* Ayuda y soporte: el WhatsApp de soporte (el equipo de Lalan no se escribe a sí mismo) */}
                    {currentUser.role !== 'super_admin' && currentUser.role !== 'support' && !currentUser.soporte && (
                      <AyudaSoporte alTocar={() => setShowUserMenu(false)} />
                    )}

                    <div className="border-t border-slate-200 dark:border-neutral-800 pt-1.5 mt-0.5 flex flex-wrap items-center justify-between gap-1">
                      <button
                        onClick={() => { setShowUserMenu(false); triggerSplash(); }}
                        className="min-h-[44px] flex items-center gap-1.5 text-[0.8125rem] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 px-2 rounded-lg transition"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Splash</span>
                      </button>
                      <button
                        onClick={() => { setShowUserMenu(false); logout(); }}
                        className="min-h-[44px] flex items-center gap-1.5 text-[0.8125rem] text-rose-500 hover:text-rose-600 font-semibold px-3 rounded-lg whitespace-nowrap transition"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Cerrar sesión</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      {largeTitle && (
        <div className="mt-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">{subtitle}</p>
          )}
        </div>
      )}

      <ThemeCustomizerModal isOpen={showThemeModal} onClose={() => setShowThemeModal(false)} />
    </header>
  );
};
