import React, { useEffect, useState } from 'react';
import { ChevronDown, Loader2, Save } from 'lucide-react';
import { CampoNumero } from '../../ui/CampoNumero';
import { Ficha } from './tipos';

const CAMPO = 'mt-1 w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-sm font-normal';

export interface DatosEditables {
  salon: string; contacto: string; tipo: string; ciudad: string; sector: string; prioridad: string; telefono: string; instagram: string;
  seguidores: number | null; agenda: string; fuente: string; operador: string; enlace: string; mensajeInicial: string; notas: string;
}

export const TIPOS = ['Salón', 'Spa', 'Uñas', 'Barbería', 'Estética', 'Pestañas/cejas', 'Otro'];

export const datosDe = (f?: Partial<Ficha> | null): DatosEditables => ({
  salon: f?.salon ?? '', contacto: f?.contacto ?? '', tipo: f?.tipo ?? '', ciudad: f?.ciudad ?? '', sector: f?.sector ?? '', prioridad: f?.prioridad ?? '',
  telefono: f?.telefono ?? '', instagram: f?.instagram ?? '', seguidores: f?.seguidores ?? null, agenda: f?.agenda ?? '', fuente: f?.fuente ?? '',
  operador: f?.operador ?? '', enlace: f?.enlace ?? '', mensajeInicial: f?.mensajeInicial ?? '', notas: f?.notas ?? '',
});

/** Los campos del prospecto (en la ficha, plegados; en «Nuevo», abiertos) */
export const CamposProspecto: React.FC<{ d: DatosEditables; onCambio: (c: Partial<DatosEditables>) => void }> = ({ d, onCambio }) => (
  <div className="grid sm:grid-cols-2 gap-2">
    <label className="text-[0.75rem] font-bold sm:col-span-2">Salón<input value={d.salon} onChange={(e) => onCambio({ salon: e.target.value })} maxLength={150} className={CAMPO} placeholder="Tress Hair Lab" /></label>
    <label className="text-[0.75rem] font-bold">WhatsApp<input type="tel" inputMode="tel" value={d.telefono} onChange={(e) => onCambio({ telefono: e.target.value })} maxLength={40} className={CAMPO} placeholder="809-555-1234" /></label>
    <label className="text-[0.75rem] font-bold">Instagram<input value={d.instagram} onChange={(e) => onCambio({ instagram: e.target.value })} maxLength={120} className={CAMPO} placeholder="@salon" /></label>
    <label className="text-[0.75rem] font-bold">Con quién hablas<input value={d.contacto} onChange={(e) => onCambio({ contacto: e.target.value })} maxLength={100} className={CAMPO} placeholder="La dueña" /></label>
    <label className="text-[0.75rem] font-bold">Tipo
      <select value={d.tipo} onChange={(e) => onCambio({ tipo: e.target.value })} className={CAMPO}>
        <option value="">—</option>
        {[...new Set([...TIPOS, ...(d.tipo ? [d.tipo] : [])])].map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </label>
    <label className="text-[0.75rem] font-bold">Sector o plaza<input value={d.sector} onChange={(e) => onCambio({ sector: e.target.value })} maxLength={120} className={CAMPO} /></label>
    <label className="text-[0.75rem] font-bold">Ciudad<input value={d.ciudad} onChange={(e) => onCambio({ ciudad: e.target.value })} maxLength={80} className={CAMPO} placeholder="Santo Domingo" /></label>
    <label className="text-[0.75rem] font-bold">Prioridad
      <select value={d.prioridad} onChange={(e) => onCambio({ prioridad: e.target.value })} className={CAMPO}>
        <option value="">—</option><option value="A">A</option><option value="B">B</option><option value="C">C</option>
      </select>
    </label>
    <label className="text-[0.75rem] font-bold">Lo trabaja<input value={d.operador} onChange={(e) => onCambio({ operador: e.target.value })} maxLength={60} className={CAMPO} placeholder="Luis Fernando" /></label>
    <label className="text-[0.75rem] font-bold">Seguidores en Instagram<CampoNumero valor={d.seguidores} onCambio={(n) => onCambio({ seguidores: n })} decimales={0} conMiles className={CAMPO} /></label>
    <label className="text-[0.75rem] font-bold">Agenda que usa<input value={d.agenda} onChange={(e) => onCambio({ agenda: e.target.value })} maxLength={60} className={CAMPO} placeholder="Fresha, libreta…" /></label>
    <label className="text-[0.75rem] font-bold">Dónde lo encontraste<input value={d.fuente} onChange={(e) => onCambio({ fuente: e.target.value })} maxLength={100} className={CAMPO} placeholder="Fresha, referida…" /></label>
    <label className="text-[0.75rem] font-bold">Enlace (web, Maps)<input value={d.enlace} onChange={(e) => onCambio({ enlace: e.target.value })} maxLength={500} className={CAMPO} /></label>
    <label className="text-[0.75rem] font-bold sm:col-span-2">Primer mensaje (se abre ya escrito en WhatsApp)<textarea value={d.mensajeInicial} onChange={(e) => onCambio({ mensajeInicial: e.target.value })} rows={4} maxLength={4000} className={CAMPO} /></label>
    <label className="text-[0.75rem] font-bold sm:col-span-2">Notas (la vendedora las lee)<textarea value={d.notas} onChange={(e) => onCambio({ notas: e.target.value })} rows={3} maxLength={8000} className={CAMPO} /></label>
  </div>
);

/** Lo que se manda al servidor: vacío = null */
export const paraGuardar = (d: DatosEditables) => ({
  ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v])),
  salon: d.salon.trim(),
});

export const DatosProspecto: React.FC<{ f: Ficha; ocupado: boolean; onGuardar: (c: Record<string, unknown>) => Promise<boolean> }> = ({ f, ocupado, onGuardar }) => {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState(datosDe(f));
  useEffect(() => { setD(datosDe(f)); }, [f]);
  const cambiado = JSON.stringify(d) !== JSON.stringify(datosDe(f));
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-neutral-800">
      <button type="button" onClick={() => setAbierto(!abierto)} className="w-full flex items-center justify-between p-3 text-[0.8125rem] font-bold cursor-pointer">
        Datos del salón <ChevronDown className={`w-4 h-4 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="p-3 pt-0 space-y-2">
          <CamposProspecto d={d} onCambio={(c) => setD({ ...d, ...c })} />
          <button type="button" disabled={ocupado || !cambiado || !d.salon.trim()} onClick={() => void onGuardar(paraGuardar(d))} className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
            {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
          </button>
        </div>
      )}
    </div>
  );
};
