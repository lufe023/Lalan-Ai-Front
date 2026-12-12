import React, { useState } from 'react';
import { Loader2, Smartphone, Sparkles, Wand2 } from 'lucide-react';
import type { Conversation } from '../../types';

/**
 * Un chat que la dueña empezó desde su WhatsApp Business (le escribió a
 * alguien por algo suyo): Lalan no se mete. Se dice aquí, donde se decide, y
 * con los dos caminos para meterla: encenderla en este chat, o decirle qué
 * responder (se encarga y retoma).
 */
export const ChatQueEmpezasteTu: React.FC<{
  conversacion: Conversation;
  agente: string;
  ventanaCerrada: boolean;
  onEncender: () => Promise<void> | void;
  onEncargar: () => void;
}> = ({ conversacion, agente, ventanaCerrada, onEncender, onEncargar }) => {
  const [encendiendo, setEncendiendo] = useState(false);
  if (!conversacion.laEmpezoElNegocio || conversacion.status === 'ai_active') return null;

  const encender = async () => {
    setEncendiendo(true);
    try { await onEncender(); } finally { setEncendiendo(false); }
  };

  return (
    <div className="mx-4 mt-2 p-3 rounded-2xl border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/30 shrink-0" role="status">
      <div className="flex items-start gap-2">
        <Smartphone className="w-4 h-4 mt-0.5 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white">Este chat lo empezaste tú desde tu WhatsApp</p>
          <p className="text-[0.75rem] text-slate-600 dark:text-neutral-300 leading-snug">
            {agente} no le contesta a {conversacion.clientName} hasta que tú la enciendas aquí o le digas qué responder.
          </p>
          <p className="mt-1 text-[0.6875rem] text-slate-500 dark:text-neutral-400 leading-snug">
            Desde tu WhatsApp también puedes escribir en el chat «/lalan encárgate» o «/lalan» y lo que quieras que haga, y «/lalan apágate» para que se calle. Tu clienta ve ese mensaje.
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={encendiendo}
          onClick={() => void encender()}
          data-medir="Chat que empezaste tú: encender a Lalan"
          className="px-3 py-1.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-[0.75rem] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
        >
          {encendiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
          Que {agente} lo atienda
        </button>
        {!ventanaCerrada && (
          <button
            type="button"
            onClick={onEncargar}
            data-medir="Chat que empezaste tú: encargárselo a Lalan"
            className="px-3 py-1.5 rounded-full bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.75rem] font-bold text-slate-700 dark:text-neutral-200 flex items-center gap-1 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" /> Encargarle algo
          </button>
        )}
      </div>
    </div>
  );
};
