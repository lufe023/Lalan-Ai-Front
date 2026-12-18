import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, CalendarClock, FileSpreadsheet, Instagram, Loader2, MessageCircle, PenLine, Plus, Search, Settings2, Target } from 'lucide-react';
import { api } from '../../../services/api';
import { useApp } from '../../../context/AppContext';
import { usePuedeEquipo } from '../../../hooks/usePuedeEquipo';
import { IOSSegmentedControl } from '../../ui/IOSSegmentedControl';
import { FichaProspecto } from './FichaProspecto';
import { VendedoraAjustes } from './VendedoraAjustes';
import { NuevoProspecto } from './NuevoProspecto';
import { leerHojaProspectos } from './leerHoja';
import { COLOR_ETAPA, ETAPAS, Etapa, FilaProspecto, ListaProspectos, NOMBRE_ETAPA, cuandoEs, telefonoBonito } from './tipos';

type Vista = 'hoy' | 'todos' | 'vendedora' | 'archivados';
const VISTAS: { id: Vista; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'todos', label: 'Todos' },
  { id: 'vendedora', label: 'Con la vendedora' },
  { id: 'archivados', label: 'Archivados' },
];

/**
 * Plataforma → Prospectos (solo super admin): los salones a los que les
 * vendemos Lalan. Luis escribe primero con el enlace de WhatsApp (sale de su
 * teléfono, la línea de soporte) y, cuando contestan, enciende a la vendedora
 * de Lalan en ese chat. Los borradores de ella esperan aquí su toque.
 */
export const ProspectosPlataforma: React.FC<{ abrirId?: string | null; onAbierto?: () => void }> = ({ abrirId, onAbierto }) => {
  const { showToast } = useApp();
  const { esSuperAdmin } = usePuedeEquipo();
  const [vista, setVista] = useState<Vista>('hoy');
  const [etapa, setEtapa] = useState<Etapa | null>(null);
  const [operador, setOperador] = useState('');
  const [q, setQ] = useState('');
  const [datos, setDatos] = useState<ListaProspectos | null>(null);
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ajustes, setAjustes] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [importando, setImportando] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (etapa) p.set('etapa', etapa);
    if (operador) p.set('operador', operador);
    if (vista === 'hoy' || vista === 'vendedora') p.set('vista', vista);
    if (vista === 'archivados') p.set('archivados', '1');
    try { setDatos(await api.get<ListaProspectos>(`/plataforma/prospectos?${p.toString()}`)); }
    catch (e) { showToast('No se pudieron cargar', (e as Error)?.message || 'Inténtalo de nuevo.', 'warning'); }
    finally { setCargando(false); }
  }, [q, etapa, operador, vista, showToast]);

  useEffect(() => { const t = setTimeout(() => void cargar(), q ? 300 : 0); return () => clearTimeout(t); }, [cargar, q]);

  // Un aviso («Borrador para…», «… te contestó») abre ese prospecto
  useEffect(() => { if (abrirId) { setAbierto(abrirId); onAbierto?.(); } }, [abrirId, onAbierto]);

  const importar = async (f: File) => {
    setImportando(true);
    try {
      const hoja = await leerHojaProspectos(f);
      if (!hoja.filas.length) { showToast('La hoja está vacía', 'No encontré filas con salones.', 'info'); return; }
      const r = await api.post<{ nuevos: number; completados: number; iguales: number; sinNombre: number }>('/plataforma/prospectos/importar', hoja);
      showToast('Hoja importada', [
        `${r.nuevos} nuevos`, r.completados ? `${r.completados} completados` : '', r.iguales ? `${r.iguales} ya estaban` : '', r.sinNombre ? `${r.sinNombre} sin nombre` : '',
      ].filter(Boolean).join(' · '), 'success');
      setVista('todos'); setEtapa(null);
      void cargar();
    } catch (e) {
      showToast('No se pudo importar', (e as Error)?.message || 'Revisa que sea la hoja de prospectos.', 'warning');
    } finally {
      setImportando(false);
      if (archivo.current) archivo.current.value = '';
    }
  };

  const total = datos?.total ?? 0;

  return (
    <section className="space-y-3 text-slate-900 dark:text-neutral-100 dark:[color-scheme:dark]">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold flex items-center gap-2"><Target className="w-4 h-4" /> Prospectos</h3>
          <p className="text-xs text-slate-500 dark:text-neutral-400">Los salones a los que les vendemos Lalan. Escribes tú primero desde tu WhatsApp; cuando contestan, la vendedora de Lalan sigue la charla y tú apruebas lo que dice.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setNuevo(true)} className="text-xs font-bold flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--primary)] text-white cursor-pointer"><Plus className="w-3.5 h-3.5" /> Nuevo</button>
          <button type="button" onClick={() => archivo.current?.click()} disabled={importando} className="text-xs font-bold flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 cursor-pointer disabled:opacity-50">
            {importando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />} Importar Excel
          </button>
          {/* Cómo trabaja la vendedora (modelo, guía, si escribe sola) es del super admin */}
          {esSuperAdmin && <button type="button" onClick={() => setAjustes(true)} className="text-xs font-bold flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-neutral-800 cursor-pointer"><Settings2 className="w-3.5 h-3.5" /> La vendedora</button>}
          <input ref={archivo} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importar(f); }} />
        </div>
      </header>

      {/* El embudo: tocar una etapa filtra */}
      {datos && total > 0 && (
        <div className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-1">
          {ETAPAS.map((e) => (
            <button key={e} type="button" onClick={() => { setEtapa(etapa === e ? null : e); if (vista === 'hoy') setVista('todos'); }}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[0.6875rem] font-bold cursor-pointer border ${etapa === e ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]' : 'border-transparent'} ${COLOR_ETAPA[e]}`}>
              {NOMBRE_ETAPA[e]} <span className="opacity-70">{datos.porEtapa[e] ?? 0}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <IOSSegmentedControl id="prospectos-vista" options={VISTAS} value={vista} onChange={(v) => setVista(v as Vista)} size="sm" />
        <label className="flex-1 min-w-[180px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-neutral-800">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Salón, @instagram, sector o teléfono" className="flex-1 bg-transparent text-sm outline-none" />
        </label>
        {datos && datos.operadores.length > 1 && (
          <select value={operador} onChange={(e) => setOperador(e.target.value)} className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-neutral-800 text-sm">
            <option value="">Todos los operadores</option>
            {datos.operadores.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        )}
      </div>

      {!datos && cargando && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando…</div>}

      {datos && total === 0 && vista !== 'archivados' && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-neutral-700 p-5 text-center space-y-2">
          <p className="text-sm font-bold">Todavía no hay prospectos</p>
          <p className="text-xs text-slate-500">Sube tu hoja de salones (prospectos-salones.xlsx) y quedan todos aquí, con su etapa, su mensaje listo y su seguimiento.</p>
          <button type="button" onClick={() => archivo.current?.click()} className="text-xs font-bold inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--primary)] text-white cursor-pointer"><FileSpreadsheet className="w-3.5 h-3.5" /> Importar Excel</button>
        </div>
      )}

      {datos && total > 0 && datos.prospectos.length === 0 && (
        <p className="text-sm text-slate-500 py-4 text-center">
          {vista === 'hoy' ? 'Nada pendiente para hoy. 🎉' : vista === 'vendedora' ? 'La vendedora no está en ningún chat todavía. Enciéndela en la ficha de un prospecto que ya te contestó.' : 'Nada con ese filtro.'}
        </p>
      )}

      <div className="space-y-2">
        {datos?.prospectos.map((p) => <Fila key={p.id} p={p} onAbrir={() => setAbierto(p.id)} />)}
      </div>

      <FichaProspecto id={abierto} onCerrar={() => setAbierto(null)} onCambio={() => void cargar()} />
      <VendedoraAjustes abierto={ajustes} onCerrar={() => setAjustes(false)} />
      <NuevoProspecto abierto={nuevo} onCerrar={() => setNuevo(false)} onCreado={(id) => { setNuevo(false); setAbierto(id); void cargar(); }} />
    </section>
  );
};

const Fila: React.FC<{ p: FilaProspecto; onAbrir: () => void }> = ({ p, onAbrir }) => {
  const seg = cuandoEs(p.proximoSeguimiento);
  const deQuien = p.ultimo ? { entrada: p.contacto || 'Ella', salida: 'Lalan', equipo: 'Tú' }[p.ultimo.de] : null;
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-neutral-800 p-3 flex gap-3 items-start hover:bg-slate-50 dark:hover:bg-neutral-800/40">
      <button type="button" onClick={onAbrir} className="flex-1 min-w-0 text-left cursor-pointer">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-bold truncate">{p.salon}</span>
          {p.prioridad && <span className="text-[0.625rem] font-bold px-1.5 rounded bg-slate-100 dark:bg-neutral-800">{p.prioridad}</span>}
          <span className={`text-[0.625rem] font-bold px-2 py-0.5 rounded-full ${COLOR_ETAPA[p.etapa]}`}>{NOMBRE_ETAPA[p.etapa]}</span>
          {p.vendedora && <span className="text-[0.625rem] font-bold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] flex items-center gap-0.5"><Bot className="w-3 h-3" /> Vendedora</span>}
          {p.borradores > 0 && <span className="text-[0.625rem] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white flex items-center gap-0.5"><PenLine className="w-3 h-3" /> Borrador por aprobar</span>}
        </div>
        <p className="text-[0.6875rem] text-slate-500 truncate">
          {[p.tipo, p.sector, p.ciudad].filter(Boolean).join(' · ')}{p.operador ? ` · lo trabaja ${p.operador}` : ''}
        </p>
        {p.ultimo && <p className="text-xs text-slate-600 dark:text-neutral-300 truncate mt-0.5"><b>{deQuien}:</b> {p.ultimo.texto}</p>}
        {seg && (
          <p className={`text-[0.6875rem] mt-0.5 flex items-center gap-1 ${seg.vencido ? 'text-rose-600 font-bold' : 'text-slate-500'}`}>
            <CalendarClock className="w-3 h-3" /> Seguimiento {seg.texto}{p.proximoPaso ? `: ${p.proximoPaso}` : ''}
          </p>
        )}
      </button>
      <div className="flex flex-col gap-1.5 shrink-0">
        {p.enlaces.whatsapp && (
          <a href={p.enlaces.whatsapp} target="_blank" rel="noreferrer" title={p.etapa === 'por_contactar' && p.mensajeInicial ? 'Abrir WhatsApp con el primer mensaje listo' : `WhatsApp ${telefonoBonito(p.telefono)}`}
            className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center"><MessageCircle className="w-4 h-4" /></a>
        )}
        {p.enlaces.instagram && (
          <a href={p.enlaces.instagram} target="_blank" rel="noreferrer" title={`Instagram @${p.instagram}`}
            className="w-9 h-9 rounded-full bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white flex items-center justify-center"><Instagram className="w-4 h-4" /></a>
        )}
      </div>
    </div>
  );
};
