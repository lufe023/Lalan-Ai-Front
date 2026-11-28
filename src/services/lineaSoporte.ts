import { useEffect, useState } from 'react';
// (no confundir con services/soporte.ts: la sesión de soporte dentro de un salón)
import { api } from './api';

/**
 * El WhatsApp de soporte de Lalan. Se cambia en Plataforma → Soporte y pagos;
 * mientras carga (o sin conexión), el de siempre.
 */
export const NUMERO_SOPORTE_FABRICA = '18092299444';

let numero = NUMERO_SOPORTE_FABRICA;
let pedido: Promise<string> | null = null;

function cargarNumero(): Promise<string> {
  pedido ??= api.get<{ numero: string }>('/public/soporte')
    .then((r) => { if (r?.numero && /^\d{10,15}$/.test(r.numero)) numero = r.numero; return numero; })
    .catch(() => numero);
  return pedido;
}

/** Plataforma lo cambió: lo nuevo sale ya, sin recargar */
export function numeroSoporteCambiado(nuevo: string) {
  numero = nuevo;
  pedido = Promise.resolve(nuevo);
}

/** El enlace que abre WhatsApp con el mensaje ya escrito */
export const waSoporte = (texto: string, a: string = numero) => `https://wa.me/${a}?text=${encodeURIComponent(texto)}`;

/** 18092299444 → 809-229-9444 */
export function numeroBonito(n: string): string {
  const d = n.replace(/\D/g, '');
  return d.length === 11 && d.startsWith('1') ? `${d.slice(1, 4)}-${d.slice(4, 7)}-${d.slice(7)}` : d ? `+${d}` : '';
}

/** El número de soporte (se pide una vez por visita) y el enlace para escribirle */
export function useLineaSoporte() {
  const [n, setN] = useState(numero);
  useEffect(() => { let vivo = true; void cargarNumero().then((x) => { if (vivo) setN(x); }); return () => { vivo = false; }; }, []);
  return { numero: n, bonito: numeroBonito(n), wa: (texto: string) => waSoporte(texto, n) };
}
