import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * Los permisos del equipo de Lalan en Plataforma. El super admin puede todo;
 * alguien del equipo (soporte, socio), solo lo que el super admin le
 * encendió. El servidor igual lo revisa: esto es para no mostrar botones que
 * no van a funcionar.
 */
export function usePuedeEquipo() {
  const { currentUser } = useAuth();
  const esSuperAdmin = currentUser?.role === 'super_admin';
  const esEquipo = currentUser?.role === 'support';
  const puede = useCallback((clave: string) => {
    if (esSuperAdmin) return true;
    if (!esEquipo) return false;
    return currentUser?.equipo?.permisos?.[clave] === true;
  }, [esSuperAdmin, esEquipo, currentUser?.equipo]);
  return { puede, esSuperAdmin, esEquipo, alcance: currentUser?.equipo?.alcance ?? 'todos' };
}
