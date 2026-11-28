import React, { useEffect, useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { api } from '../../services/api';
import { useLineaSoporte } from '../../services/lineaSoporte';

/**
 * «Ayuda y soporte» en el menú de la cuenta: abre el WhatsApp de soporte con
 * el salón y el nombre ya escritos. Ahí contesta Lalan al momento y, si hace
 * falta, pasa la charla al equipo.
 */
export const AyudaSoporte: React.FC<{ alTocar?: () => void }> = ({ alTocar }) => {
  const soporte = useLineaSoporte();
  const [texto, setTexto] = useState('Hola, necesito ayuda con Lalan.');
  useEffect(() => {
    let vivo = true;
    api.get<{ texto: string }>('/soporte').then((r) => { if (vivo && r?.texto) setTexto(r.texto); }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);
  return (
    <a
      href={soporte.wa(texto)}
      target="_blank"
      rel="noopener"
      onClick={alTocar}
      data-medir="Menú: Ayuda y soporte"
      className="w-full min-h-[44px] flex items-center gap-2 px-2 rounded-lg text-[0.8125rem] font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 border-t border-slate-200 dark:border-neutral-800 transition cursor-pointer"
    >
      <LifeBuoy className="w-4 h-4 text-[var(--primary)]" />
      <span className="flex-1">Ayuda y soporte</span>
      <span className="text-[0.6875rem] font-normal text-slate-400 dark:text-neutral-500">WhatsApp {soporte.bonito}</span>
    </a>
  );
};
