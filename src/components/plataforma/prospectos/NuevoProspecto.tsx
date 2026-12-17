import React, { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { IOSModal } from '../../ui/IOSModal';
import { CamposProspecto, datosDe, paraGuardar } from './DatosProspecto';
import { Ficha } from './tipos';

/** Un prospecto a mano (uno que te refirieron, uno de Instagram) */
export const NuevoProspecto: React.FC<{ abierto: boolean; onCerrar: () => void; onCreado: (id: string) => void }> = ({ abierto, onCerrar, onCreado }) => {
  const { showToast } = useApp();
  const [d, setD] = useState(datosDe(null));
  const [guardando, setGuardando] = useState(false);
  const crear = async () => {
    setGuardando(true);
    try {
      const f = await api.post<Ficha>('/plataforma/prospectos', paraGuardar(d));
      setD(datosDe(null));
      onCreado(f.id);
    } catch (e) {
      showToast('No se pudo agregar', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning');
    } finally { setGuardando(false); }
  };
  return (
    <IOSModal isOpen={abierto} onClose={onCerrar} title="Nuevo prospecto" subtitle="Con el WhatsApp o el Instagram basta" forma="ventana" id="nuevo-prospecto">
      <div className="space-y-3 text-slate-900 dark:text-neutral-100">
        <CamposProspecto d={d} onCambio={(c) => setD({ ...d, ...c })} />
        <button type="button" disabled={guardando || !d.salon.trim()} onClick={() => void crear()} className="w-full px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer">
          {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Agregar
        </button>
      </div>
    </IOSModal>
  );
};
