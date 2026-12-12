/**
 * El enlace de un embajador (lalan…/?ref=ANA): se guarda al llegar a la
 * página para que, si crea su cuenta días después, el salón quede con quien
 * lo recomendó. Vale 60 días; el último enlace que abrió es el que cuenta.
 */
const CLAVE = 'lalan_ref';
const DIAS = 60;

/** Letras, números y guiones en mayúsculas (lo mismo que guarda el servidor) */
export function limpiarRef(v: string | null | undefined): string {
  return (v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9-]+/g, '').replace(/^-+|-+$/g, '').slice(0, 30);
}

/** Si la dirección trae ?ref=, se guarda */
export function guardarRefDeDireccion(): void {
  try {
    const ref = limpiarRef(new URLSearchParams(window.location.search).get('ref'));
    if (ref) localStorage.setItem(CLAVE, JSON.stringify({ ref, hasta: Date.now() + DIAS * 86_400_000 }));
  } catch { /* sin localStorage: solo vale la dirección */ }
}

/** El código guardado (o el de la dirección), si no venció */
export function refGuardado(): string | null {
  const deDireccion = limpiarRef(new URLSearchParams(window.location.search).get('ref'));
  if (deDireccion) return deDireccion;
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as { ref?: string; hasta?: number } | null;
    if (g?.ref && (g.hasta ?? 0) > Date.now()) return limpiarRef(g.ref) || null;
  } catch { /* nada guardado */ }
  return null;
}

/** El salón ya se creó: el enlace no se usa otra vez */
export function olvidarRef(): void {
  try { localStorage.removeItem(CLAVE); } catch { /* nada */ }
}
