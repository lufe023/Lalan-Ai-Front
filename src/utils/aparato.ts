const CLAVE_APARATO = 'lalan_guest_device';

/**
 * El id anónimo de este aparato para las páginas públicas (pedir canción,
 * tomar turno): se crea una vez, al azar, y se reutiliza. No dice nada del
 * teléfono ni de su dueña.
 */
export function idDelAparato(): string {
  try {
    const guardado = localStorage.getItem(CLAVE_APARATO);
    if (guardado && /^[A-Za-z0-9_-]{16,64}$/.test(guardado)) return guardado;
  } catch { /* modo privado estricto: se usa uno de esta visita */ }
  const nuevo =
    (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
      ? crypto.randomUUID()
      : Array.from({ length: 32 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  try { localStorage.setItem(CLAVE_APARATO, nuevo); } catch { /* noop */ }
  return nuevo;
}
