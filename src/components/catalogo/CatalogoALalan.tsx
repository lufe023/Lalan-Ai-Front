import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ExternalLink, FileText, Film, ImagePlus, Link2, Loader2, Package, Palette, Scissors, Sparkles, Store } from 'lucide-react';
import { IOSModal } from '../ui/IOSModal';
import { IOSToggle } from '../ui/IOSToggle';
import { VideoProcesando, VistaVideo, miniaturaDeYoutube } from './VideoProcesando';
import { api, blobProtegido, subirArchivo } from '../../services/api';
import { bienvenidaApi } from '../../services/bienvenida';
import { reducirFoto } from '../../utils/reducirFoto';
import { VIDEO_SUBE_ENTERO, formularioDeVideo, paginasDelPdf } from '../../utils/aligerarArchivo';
import { fotoGenericaComoDataUrl, fotosSugeridas } from './FotoSugerida';
import { useApp } from '../../context/AppContext';
import { SelectorDeCategoria } from './SelectorDeCategoria';
import type { TipoCategoria } from '../../types';
import type { SalonProduct } from '../../types';
import type { ServicioLeido } from '../../types/bienvenida';
import { type EstadoCanva, conectarCanva, desconectarCanva, esEnlaceDeCanva, estadoCanva, paginasDeCanva, tomarEnlacePendiente } from '../../utils/canva';
import { type RecuadroEnFoto, archivoDeDataUrl, recortarFoto } from '../../utils/recortarFoto';

/** Fotos por pedido (lo mismo que acepta el servidor) */
const FOTOS_POR_VEZ = 3;
/** Fotos o páginas de PDF (o de Canva) que se leen en total (en pedidos de 3) */
const FOTOS_EN_TOTAL = 15;
const ACEPTA = 'video/*,image/jpeg,image/png,image/webp,application/pdf';

interface ProductoLeido {
  nombre: string;
  marca: string | null;
  categoria: string | null;
  precio?: number | null;
  descripcion?: string | null;
  lalanDice?: string;
  cuadro?: number | null;
  /** Dónde está su foto en las páginas del catálogo (la imagen, contada en el pedido) */
  foto?: FotoEnCatalogo | null;
  yaExiste: { id: string; nombre: string } | null;
}
interface FotoEnCatalogo extends RecuadroEnFoto { imagen: number }
type ServicioDeCatalogo = ServicioLeido & { foto?: FotoEnCatalogo | null };
interface DelVideo { video: 'archivo' | 'instagram' | 'youtube'; deQueTrata: string; cuadros: string[]; productos: ProductoLeido[] }
interface DelCatalogo { servicios: ServicioDeCatalogo[]; productos: ProductoLeido[] }

interface FilaProducto {
  marcado: boolean; nombre: string; precio: string; categoria: string;
  descripcion: string; lalanDice: string; cuadro: number | null; yaExiste: ProductoLeido['yaExiste'];
}
interface FilaServicio {
  marcado: boolean; nombre: string; precio: string; duracion: number | null;
  categoria: string | null; categoriaNombre: string | null; plantilla: string | null; serviceId: string | null;
  /** Su portada: uno de los recortes del catálogo */
  cuadro: number | null;
}

/** Lo que Lalan no puede abrir sola de un enlace de Canva: conectar la cuenta, o el PDF */
interface AvisoCanva { enlace: string; motivo: 'conectar' | 'pdf' }

/**
 * La categoría de lo que se va a crear, a la vista y con espacio: se toca y
 * se abre ahí mismo la lista de las del salón, con «Nueva categoría».
 */
const CategoriaDeFila: React.FC<{
  kind: TipoCategoria; value: string | null; nombreSugerido?: string | null; abierta: boolean;
  onAbrir: () => void; onChange: (key: string) => void;
}> = ({ kind, value, nombreSugerido, abierta, onAbrir, onChange }) => {
  const { categoriaPorClave } = useApp();
  const c = value ? categoriaPorClave(kind, value) : undefined;
  const texto = c ? `${c.icon ?? ''} ${c.name}`.trim() : nombreSugerido || null;
  return (
    <div>
      <button type="button" onClick={onAbrir} aria-expanded={abierta}
        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left cursor-pointer transition ${texto
          ? 'bg-slate-50 dark:bg-neutral-800 border-slate-200 dark:border-neutral-700'
          : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'}`}>
        <span className="text-[0.625rem] font-bold uppercase tracking-wide text-slate-400 shrink-0">Categoría</span>
        <span className={`flex-1 min-w-0 truncate text-[0.8125rem] font-semibold ${texto ? 'text-slate-900 dark:text-white' : 'text-amber-700 dark:text-amber-300'}`}>
          {texto ?? 'Elige una'}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {abierta && (
        <div className="mt-2">
          <SelectorDeCategoria kind={kind} value={value ?? ''} onChange={(key) => onChange(key)} />
        </div>
      )}
    </div>
  );
};

/**
 * Un enlace de Canva que Lalan no puede abrir sola todavía: si leer Canva
 * está activo, que conecte su cuenta (una vez); si no, los pasos para
 * bajarlo en PDF, con el botón a su diseño y el de elegir el archivo.
 */
const TarjetaCanva: React.FC<{ aviso: AvisoCanva; conectando: boolean; onConectar: () => void; onElegirPdf: () => void }> = ({ aviso, conectando, onConectar, onElegirPdf }) => {
  const [verPdf, setVerPdf] = useState(aviso.motivo === 'pdf');
  useEffect(() => setVerPdf(aviso.motivo === 'pdf'), [aviso.motivo]);
  const paso = 'flex gap-2.5 items-start';
  const numero = 'w-5 h-5 shrink-0 rounded-full bg-purple-600 text-white text-[0.625rem] font-bold flex items-center justify-center mt-px';
  return (
    <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-900 space-y-3">
      {aviso.motivo === 'conectar' && (
        <>
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-purple-600 text-white flex items-center justify-center"><Palette className="w-5 h-5" /></span>
            <div>
              <p className="text-[0.8125rem] font-bold text-slate-900 dark:text-white">Conecta tu Canva una vez</p>
              <p className="text-slate-600 dark:text-neutral-300">Así Lalan abre tus diseños con solo pegar el enlace, lee cada página y usa tus fotos de portada.</p>
            </div>
          </div>
          <button type="button" onClick={onConectar} disabled={conectando}
            className="w-full py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2">
            {conectando ? <><Loader2 className="w-4 h-4 animate-spin" /> Esperando a Canva…</> : 'Conectar Canva y leer mi diseño'}
          </button>
          {!verPdf && (
            <button type="button" onClick={() => setVerPdf(true)} className="w-full text-center text-[0.6875rem] font-semibold text-purple-700 dark:text-purple-300 cursor-pointer hover:underline">
              Prefiero pasártelo en PDF
            </button>
          )}
        </>
      )}
      {verPdf && (
        <>
          <p className="text-[0.8125rem] font-bold text-slate-900 dark:text-white">{aviso.motivo === 'pdf' ? 'Pásame tu diseño en PDF' : 'O en PDF, en 3 pasos'}</p>
          <ol className="space-y-2 text-slate-700 dark:text-neutral-200">
            <li className={paso}><span className={numero}>1</span>
              <span>Abre tu diseño en Canva. <a href={aviso.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-purple-700 dark:text-purple-300 hover:underline">Abrir mi diseño <ExternalLink className="w-3 h-3" /></a></span>
            </li>
            <li className={paso}><span className={numero}>2</span><span>Toca <b>Compartir</b> → <b>Descargar</b> → tipo <b>PDF estándar</b> → <b>Descargar</b>.</span></li>
            <li className={paso}><span className={numero}>3</span><span>Arrástralo aquí arriba o elígelo. Lalan lee cada página y usa tus fotos de portada.</span></li>
          </ol>
          <button type="button" onClick={onElegirPdf}
            className="w-full py-2.5 rounded-full border border-purple-300 dark:border-purple-800 bg-white dark:bg-neutral-900 font-bold text-purple-700 dark:text-purple-300 cursor-pointer inline-flex items-center justify-center gap-2">
            <FileText className="w-4 h-4" /> Elegir el PDF
          </button>
        </>
      )}
    </div>
  );
};

const mismoNombre = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Sin conexión el navegador dice «Failed to fetch»: eso no se le enseña a la dueña */
const mensaje = (e: any, porDefecto: string) => {
  const m = String(e?.message ?? '');
  return !m || /failed to fetch|networkerror|load failed/i.test(m) ? porDefecto : m;
};
const precioValido = (p: string) => Number(p.replace(',', '.')) > 0;
const normal = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** La portada que sigue al tocarla: las fotos del catálogo, una por una, y al final sin foto */
const siguienteCuadro = (actual: number | null, total: number) => (actual == null ? 0 : actual + 1 >= total ? null : actual + 1);

/**
 * «Pásale a Lalan tu catálogo»: un video (su reel, YouTube o del teléfono),
 * fotos o el PDF de su catálogo impreso o de un diseño. Lalan saca los
 * productos (y los servicios, del catálogo) con su precio si lo trae; la
 * dueña solo revisa, pone el precio que falte y toca «Crear».
 */
export const CatalogoALalan: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  /** Abre la ficha de un producto que ya estaba en el catálogo */
  onAbrirProducto: (id: string) => void;
}> = ({ isOpen, onClose, onAbrirProducto }) => {
  const { categoriasDe, addProduct, galeriaProducto, galeriaServicio, recargarCatalogo, showToast } = useApp();
  const categoriasProducto = categoriasDe('product');

  const [enlace, setEnlace] = useState('');
  const [leyendo, setLeyendo] = useState<VistaVideo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const archivoRef = useRef<HTMLInputElement>(null);

  const [origen, setOrigen] = useState<{ tipo: 'video' | 'catalogo'; video?: File; enlace?: string; deQueTrata?: string } | null>(null);
  const [cuadros, setCuadros] = useState<string[]>([]);
  const [productos, setProductos] = useState<FilaProducto[]>([]);
  const [servicios, setServicios] = useState<FilaServicio[]>([]);
  const [videoEnVitrina, setVideoEnVitrina] = useState(true);
  /** La fila con la lista de categorías abierta («p3», «s0»): una a la vez */
  const [categoriaAbierta, setCategoriaAbierta] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [hecho, setHecho] = useState<{ productos: number; servicios: number } | null>(null);
  const [canva, setCanva] = useState<EstadoCanva | null>(null);
  const [avisoCanva, setAvisoCanva] = useState<AvisoCanva | null>(null);
  const [conectandoCanva, setConectandoCanva] = useState(false);
  /** Lo que se leyó de Canva, para decirlo arriba de la lista */
  const [deCanva, setDeCanva] = useState<{ titulo: string; leidas: number; total: number } | null>(null);

  const empezarDeNuevo = () => {
    setEnlace(''); setLeyendo(null); setError(null); setOrigen(null); setCuadros([]);
    setProductos([]); setServicios([]); setHecho(null); setVideoEnVitrina(true); setAvisoCanva(null); setDeCanva(null);
  };
  useEffect(() => { if (!isOpen) empezarDeNuevo(); }, [isOpen]);

  // Al abrir: si Canva está conectado (para decirlo) y, si volvió de conectarlo, sigue con el diseño que estaba leyendo
  useEffect(() => {
    if (!isOpen) return;
    let vivo = true;
    const pendiente = tomarEnlacePendiente();
    estadoCanva().catch(() => null).then((e) => {
      if (!vivo) return;
      setCanva(e);
      if (pendiente) { setEnlace(pendiente); void leerCanva(pendiente, e); }
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const filaDe = (p: ProductoLeido): FilaProducto => ({
    marcado: !p.yaExiste,
    nombre: p.nombre,
    precio: p.precio ? String(p.precio) : '',
    categoria: p.categoria ?? categoriasProducto[0]?.key ?? '',
    descripcion: p.descripcion ?? '',
    lalanDice: p.lalanDice ?? '',
    cuadro: p.cuadro ?? null,
    yaExiste: p.yaExiste,
  });

  /**
   * Las fotos que Lalan marcó en las páginas, recortadas: cada servicio y
   * producto trae dónde está la suya. Devuelve los recortes (sin repetir) y
   * cuál le toca a cada uno.
   */
  const recortar = async (paginas: File[], marcas: (FotoEnCatalogo & { desde: number } | null)[]) => {
    const recortes: string[] = [];
    const porClave = new Map<string, number>();
    const indices: (number | null)[] = [];
    for (const m of marcas) {
      const pagina = m ? paginas[m.desde + m.imagen] : undefined;
      if (!m || !pagina || pagina.type === 'application/pdf') { indices.push(null); continue; }
      const clave = `${m.desde + m.imagen}:${Math.round(m.x)}:${Math.round(m.y)}:${Math.round(m.ancho)}:${Math.round(m.alto)}`;
      if (!porClave.has(clave)) {
        const url = await recortarFoto(pagina, m);
        if (url) { porClave.set(clave, recortes.length); recortes.push(url); }
      }
      indices.push(porClave.get(clave) ?? null);
    }
    return { recortes, indices };
  };

  /** Un video: subido o el enlace de su reel o de YouTube */
  const leerVideo = async (archivo?: File, link?: string) => {
    const url = archivo ? URL.createObjectURL(archivo) : undefined;
    setError(null);
    setLeyendo(archivo ? { tipo: 'archivo', url } : /youtu/i.test(link!) ? { tipo: 'youtube', url: miniaturaDeYoutube(link!) } : { tipo: 'instagram' });
    try {
      let r: DelVideo;
      if (archivo) {
        // Uno pesado no sube entero: va aligerado (cuadros y audio)
        r = await subirArchivo<DelVideo>('/lalan-dice/productos-del-video', await formularioDeVideo(archivo));
      } else {
        r = await api.post<DelVideo>('/lalan-dice/productos-del-video', { enlace: link });
      }
      setOrigen({ tipo: 'video', video: archivo, enlace: archivo ? undefined : link, deQueTrata: r.deQueTrata });
      setCuadros(r.cuadros);
      setProductos(r.productos.map(filaDe));
      setServicios([]);
      // Un video con un solo producto es SU video: va a su Vitrina. Con varios, que ella decida
      setVideoEnVitrina(r.productos.length === 1 && r.video !== 'youtube' && !(archivo && archivo.size > VIDEO_SUBE_ENTERO));
    } catch (e) {
      setError(mensaje(e, 'No pude conectar con Lalan ahora mismo. Inténtalo en un momento.'));
    } finally {
      setLeyendo(null);
      if (url) URL.revokeObjectURL(url);
    }
  };

  /** Fotos o PDF de su catálogo impreso, un flyer o un diseño */
  const leerCatalogo = async (fotos: File[]) => {
    const primera = fotos.find(f => f.type.startsWith('image/'));
    const url = primera ? URL.createObjectURL(primera) : undefined;
    setError(null);
    setLeyendo({ tipo: 'foto', url });
    try {
      // Los PDF se vuelven fotos aquí (uno pesado ya no choca con el tope de 8 MB) y todo va reducido
      const paginas: File[] = [];
      for (const x of fotos) {
        if (paginas.length >= FOTOS_EN_TOTAL) break;
        if (x.type !== 'application/pdf') { paginas.push(x); continue; }
        paginas.push(...await paginasDelPdf(x, FOTOS_EN_TOTAL - paginas.length).catch(() => [x]));
      }
      const listas = await Promise.all(paginas.slice(0, FOTOS_EN_TOTAL).map(reducirFoto));
      const r: DelCatalogo = { servicios: [], productos: [] };
      // De qué pedido vino cada uno: la foto que marcó Lalan se cuenta dentro de su pedido
      const desdeP: number[] = [];
      const desdeS: number[] = [];
      for (let i = 0; i < listas.length; i += FOTOS_POR_VEZ) {
        const f = new FormData();
        for (const x of listas.slice(i, i + FOTOS_POR_VEZ)) f.append('fotos', x);
        const parte = await subirArchivo<DelCatalogo>('/bienvenida/foto-catalogo', f);
        // Lo que sale en dos páginas se cuenta una vez
        for (const p of parte.productos) if (!r.productos.some(q => mismoNombre(q.nombre, p.nombre))) { r.productos.push(p); desdeP.push(i); }
        for (const s of parte.servicios) if (!r.servicios.some(q => mismoNombre(q.leido, s.leido))) { r.servicios.push(s); desdeS.push(i); }
      }
      if (!r.productos.length && !r.servicios.length) {
        setError('No vi productos ni servicios en eso. Prueba con una foto más clara de tu catálogo o de tu lista de precios.');
        return;
      }
      // Las fotos de su catálogo, recortadas, son las portadas (ella las cambia tocándolas)
      const { recortes, indices } = await recortar(listas, [
        ...r.productos.map((p, i) => (p.foto ? { ...p.foto, desde: desdeP[i] } : null)),
        ...r.servicios.map((s, i) => (s.foto ? { ...s.foto, desde: desdeS[i] } : null)),
      ]);
      setOrigen({ tipo: 'catalogo' });
      setCuadros(recortes);
      setProductos(r.productos.map((p, i) => ({ ...filaDe(p), cuadro: indices[i] })));
      setServicios(r.servicios.map((s, i) => ({
        marcado: true,
        nombre: s.leido,
        precio: s.precio ? String(s.precio) : '',
        duracion: s.duracion,
        categoria: s.categoria,
        categoriaNombre: s.categoriaNombre ?? null,
        plantilla: s.plantilla,
        serviceId: s.serviceIdExistente,
        cuadro: indices[r.productos.length + i] ?? null,
      })));
      setVideoEnVitrina(false);
    } catch (e) {
      setError(mensaje(e, 'No pude conectar con Lalan ahora mismo. Inténtalo en un momento.'));
    } finally {
      setLeyendo(null);
      if (url) URL.revokeObjectURL(url);
    }
  };

  const recibirArchivos = (lista: FileList | File[] | null) => {
    const archivos = Array.from(lista ?? []);
    if (!archivos.length) return;
    const video = archivos.find(f => f.type.startsWith('video/'));
    if (video) { void leerVideo(video); return; }
    const fotos = archivos.filter(f => f.type.startsWith('image/') || f.type === 'application/pdf');
    if (fotos.length) { void leerCatalogo(fotos); return; }
    setError('Eso no lo puedo leer. Pásame un video, fotos o el PDF de tu catálogo.');
  };

  /**
   * Un diseño de Canva: con su cuenta conectada, Lalan baja las páginas y las
   * lee como un PDF. Sin conectar, se le ofrece conectarla (o el PDF si leer
   * Canva todavía no está activo).
   */
  const leerCanva = async (link: string, estado: EstadoCanva | null = canva) => {
    setError(null);
    setAvisoCanva(null);
    const e = estado ?? await estadoCanva().catch(() => null);
    if (e) setCanva(e);
    if (!e?.disponible) { setAvisoCanva({ enlace: link, motivo: 'pdf' }); return; }
    if (!e.conectada) { setAvisoCanva({ enlace: link, motivo: 'conectar' }); return; }
    setLeyendo({ tipo: 'foto' });
    try {
      const r = await paginasDeCanva(link);
      const paginas = await Promise.all(r.paginas.map((u, i) => archivoDeDataUrl(u, `canva-${i + 1}.jpg`)));
      setDeCanva({ titulo: r.titulo, leidas: paginas.length, total: r.total });
      await leerCatalogo(paginas);
    } catch (x) {
      setLeyendo(null);
      setError(mensaje(x, 'No pude abrir tu diseño de Canva ahora mismo.'));
      // Si Canva no lo dejó abrir, el camino del PDF siempre sirve
      setAvisoCanva({ enlace: link, motivo: 'pdf' });
    }
  };

  const conectarYLeer = async (link: string) => {
    setConectandoCanva(true);
    setError(null);
    try {
      const e = await conectarCanva(link);
      if (!e) return; // se fue a Canva en esta pestaña: al volver sigue sola
      setCanva(e);
      await leerCanva(link, e);
    } catch (x) {
      setError(mensaje(x, 'No se pudo conectar Canva. Inténtalo de nuevo.'));
    } finally {
      setConectandoCanva(false);
    }
  };

  const quitarCanva = async () => {
    try { await desconectarCanva(); setCanva(c => (c ? { ...c, conectada: false, cuenta: null } : c)); }
    catch (x) { setError(mensaje(x, 'No se pudo desconectar Canva.')); }
  };

  const leerEnlace = () => {
    const link = enlace.trim();
    if (!/^https?:\/\//i.test(link)) { setError('Pega el enlace completo de tu reel, del video de YouTube o de tu diseño de Canva.'); return; }
    if (esEnlaceDeCanva(link)) { void leerCanva(link); return; }
    void leerVideo(undefined, link);
  };

  /* Arrastrar y soltar: un video, fotos, un PDF o un enlace */
  const traeAlgo = (e: React.DragEvent) => {
    const t = Array.from(e.dataTransfer?.types ?? []);
    return t.includes('Files') || t.includes('text/uri-list');
  };
  const alSoltar = (e: React.DragEvent) => {
    if (!traeAlgo(e)) return;
    e.preventDefault();
    setArrastrando(false);
    if (e.dataTransfer.files?.length) { recibirArchivos(e.dataTransfer.files); return; }
    const link = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')).split('\n')[0].trim();
    if (/^https?:\/\//i.test(link)) { setEnlace(link); if (esEnlaceDeCanva(link)) void leerCanva(link); else void leerVideo(undefined, link); }
  };

  const cambiarProducto = (i: number, cambio: Partial<FilaProducto>) => setProductos(l => l.map((p, j) => (j === i ? { ...p, ...cambio } : p)));
  const cambiarServicio = (i: number, cambio: Partial<FilaServicio>) => setServicios(l => l.map((s, j) => (j === i ? { ...s, ...cambio } : s)));

  const productosACrear = productos.filter(p => p.marcado && !p.yaExiste);
  const serviciosAGuardar = servicios.filter(s => s.marcado);
  const faltanPrecios = [...productosACrear, ...serviciosAGuardar].filter(x => !precioValido(x.precio)).length;
  const total = productosACrear.length + serviciosAGuardar.length;

  /** El video del reel, una sola vez, para la Vitrina de lo que se cree */
  const videoParaVitrina = async (): Promise<File | null> => {
    if (!videoEnVitrina || origen?.tipo !== 'video') return null;
    if (origen.video) return origen.video.size > VIDEO_SUBE_ENTERO ? null : origen.video;
    if (origen.enlace && /instagr/i.test(origen.enlace)) {
      const url = await blobProtegido(`/lalan-dice/video-instagram?enlace=${encodeURIComponent(origen.enlace)}`);
      try { return new File([await (await fetch(url)).blob()], 'instagram.mp4', { type: 'video/mp4' }); }
      finally { URL.revokeObjectURL(url); }
    }
    return null;
  };

  const crear = async () => {
    if (!total || faltanPrecios || creando) return;
    setCreando(true);
    setError(null);
    let hechos = 0;
    try {
      const video = productosACrear.length ? await videoParaVitrina().catch(() => null) : null;
      for (const p of productosACrear) {
        const precio = Number(p.precio.replace(',', '.'));
        const cat = categoriasProducto.find(c => c.key === p.categoria) ?? categoriasProducto[0];
        const nuevo: SalonProduct = await addProduct({
          name: p.nombre.trim(), category: (cat?.key ?? '') as any, categoryName: cat?.name ?? '',
          sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`, basePrice: precio, stock: 0, unit: 'unit',
          description: p.descripcion.trim() || undefined, lalanDice: p.lalanDice.trim() || undefined,
          aiAvailable: true, enVitrina: true, vitrinaPrecio: 'exacto', preparedToOrder: false, supplyOnly: false,
          priceTiers: [{ id: `ptier_${Date.now()}`, name: 'Precio Venta Público (PVP)', price: precio, isDefault: true, description: 'Venta individual estándar' }],
        } as any);
        // La portada y el video: si fallan, el producto ya quedó creado
        if (p.cuadro != null && cuadros[p.cuadro]) {
          await galeriaProducto(nuevo.id, { agregar: cuadros[p.cuadro] }).catch(() => undefined);
        } else {
          // Sin cuadro (un catálogo impreso): la foto de presentación de Plataforma, si hay una de lo que es
          const s = await fotosSugeridas(nuevo.id).catch(() => null);
          if (s?.fotos[0]) {
            await fotoGenericaComoDataUrl(s.fotos[0].url).then(f => galeriaProducto(nuevo.id, { agregar: f })).catch(() => undefined);
          }
        }
        if (video) await galeriaProducto(nuevo.id, { video }).catch(() => undefined);
        hechos += 1;
      }
      if (serviciosAGuardar.length) {
        await bienvenidaApi.servicios(serviciosAGuardar.map(s => ({
          plantilla: s.plantilla ?? undefined,
          serviceId: s.serviceId ?? undefined,
          nombre: s.nombre.trim(),
          categoria: s.categoria ?? undefined,
          precio: Number(s.precio.replace(',', '.')),
          duracion: s.duracion ?? undefined,
        })));
        // La portada de su catálogo, a los que todavía no tienen foto (si falla, el servicio ya quedó)
        const conFoto = serviciosAGuardar.filter(s => s.cuadro != null && cuadros[s.cuadro]);
        if (conFoto.length) {
          const lista = await api.get<{ id: string; name: string; fotoId?: string | null }[]>('/services').catch(() => []);
          for (const s of conFoto) {
            const sv = lista.find(x => (s.serviceId ? x.id === s.serviceId : normal(x.name) === normal(s.nombre)));
            if (sv && !sv.fotoId) await galeriaServicio(sv.id, { agregar: cuadros[s.cuadro!] }).catch(() => undefined);
          }
        }
        await recargarCatalogo();
      }
      setHecho({ productos: hechos, servicios: serviciosAGuardar.length });
    } catch (e) {
      setError(mensaje(e, 'No se pudo crear todo. Lo que ya se creó quedó en tu catálogo.'));
      if (hechos) showToast('Creados en parte', `${hechos} producto${hechos === 1 ? '' : 's'} quedaron en tu catálogo.`, 'warning');
    } finally {
      setCreando(false);
    }
  };

  const entrada = 'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.8125rem] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]';

  return (
    <IOSModal isOpen={isOpen} onClose={onClose} title="Pásale a Lalan tu catálogo" subtitle="Un video, fotos, el PDF o tu diseño de Canva: Lalan crea los productos y servicios">
      <div className="space-y-4 text-xs pb-6">
        {hecho ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <span className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 flex items-center justify-center"><Check className="w-7 h-7" /></span>
            <p className="text-[0.9375rem] font-bold text-slate-900 dark:text-white">
              {[hecho.productos ? `${hecho.productos} producto${hecho.productos === 1 ? '' : 's'}` : null,
                hecho.servicios ? `${hecho.servicios} servicio${hecho.servicios === 1 ? '' : 's'}` : null].filter(Boolean).join(' y ')} en tu catálogo
            </p>
            <p className="text-slate-500 dark:text-neutral-400 max-w-sm">
              Ya están en la Vitrina y Lalan los ofrece en los chats. Las existencias se suman con «Recibir mercancía» cuando llegue la mercancía.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={empezarDeNuevo} className="px-4 py-2 rounded-full border border-slate-200 dark:border-neutral-700 font-bold text-slate-700 dark:text-neutral-200 cursor-pointer">Pasarle otro</button>
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-full bg-[var(--primary)] text-white font-bold cursor-pointer">Listo</button>
            </div>
          </div>
        ) : leyendo ? (
          <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-900">
            <VideoProcesando vista={leyendo} />
          </div>
        ) : !origen ? (
          <>
            <div
              onDragEnter={e => { if (traeAlgo(e)) { e.preventDefault(); setArrastrando(true); } }}
              onDragOver={e => { if (traeAlgo(e)) e.preventDefault(); }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={alSoltar}
              onClick={() => archivoRef.current?.click()}
              className={`p-6 rounded-2xl border-2 border-dashed flex flex-col items-center text-center gap-2 cursor-pointer transition ${arrastrando
                ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/40'
                : 'border-slate-300 dark:border-neutral-700 hover:border-purple-400 hover:bg-purple-50/50 dark:hover:bg-purple-950/20'}`}
            >
              <div className="flex gap-2 text-purple-600 dark:text-purple-300">
                <Film className="w-6 h-6" /><ImagePlus className="w-6 h-6" /><FileText className="w-6 h-6" />
              </div>
              <p className="text-[0.8125rem] font-bold text-slate-900 dark:text-white">
                {arrastrando ? 'Suéltalo y Lalan lo lee' : 'Arrastra aquí un video, fotos o el PDF de tu catálogo'}
              </p>
              <p className="text-slate-500 dark:text-neutral-400">o toca para elegirlo. Si tu catálogo trae precios, Lalan los copia.</p>
              <input ref={archivoRef} type="file" multiple accept={ACEPTA} className="hidden"
                onChange={e => { const f = e.target.files; recibirArchivos(f ? Array.from(f) : null); e.target.value = ''; }} />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[0.6875rem] font-semibold text-slate-400 uppercase tracking-wide">O el enlace de tu reel, de YouTube o de tu diseño de Canva</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input value={enlace} onChange={e => { setEnlace(e.target.value); setAvisoCanva(null); }} onKeyDown={e => { if (e.key === 'Enter') leerEnlace(); }}
                    placeholder="https://www.instagram.com/reel/…" className={`${entrada} pl-9`} />
                </div>
                <button type="button" onClick={leerEnlace} disabled={!enlace.trim()}
                  className="px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer disabled:opacity-50">Leer</button>
              </div>
              <p className="text-[0.625rem] text-slate-400">
                De Instagram solo se leen los posts de tu cuenta conectada.
                {canva?.conectada && <> Canva: {canva.cuenta ?? 'conectado'} · <button type="button" onClick={() => void quitarCanva()} className="underline cursor-pointer">Desconectar</button></>}
              </p>
            </div>
            {error && <p className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">{error}</p>}
            {avisoCanva && (
              <TarjetaCanva aviso={avisoCanva} conectando={conectandoCanva}
                onConectar={() => void conectarYLeer(avisoCanva.enlace)}
                onElegirPdf={() => archivoRef.current?.click()} />
            )}
          </>
        ) : (
          <>
            {origen.tipo === 'catalogo' && deCanva && (
              <p className="flex items-start gap-2 text-slate-600 dark:text-neutral-300">
                <Palette className="w-4 h-4 text-purple-500 shrink-0 mt-px" />
                <span>
                  Lalan leyó tu diseño de Canva{deCanva.titulo ? ` «${deCanva.titulo}»` : ''}: {deCanva.leidas} página{deCanva.leidas === 1 ? '' : 's'}
                  {deCanva.total > deCanva.leidas ? ` de ${deCanva.total}. Las demás, pásamelas en otra vuelta.` : '.'}
                </span>
              </p>
            )}
            {origen.tipo === 'catalogo' && cuadros.length > 0 && (
              <p className="flex items-start gap-2 text-slate-600 dark:text-neutral-300">
                <ImagePlus className="w-4 h-4 text-purple-500 shrink-0 mt-px" /> Usé las fotos de tu catálogo de portada. Toca una para cambiarla; después la acomodas en su ficha.
              </p>
            )}
            {origen.deQueTrata && (
              <p className="flex items-start gap-2 text-slate-600 dark:text-neutral-300">
                <Sparkles className="w-4 h-4 text-purple-500 shrink-0 mt-px" /> Lalan vio: {origen.deQueTrata}
              </p>
            )}

            {productos.length > 0 && (
              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[0.75rem] font-bold text-slate-900 dark:text-white"><Package className="w-4 h-4" /> Productos</h3>
                {productos.map((p, i) => (
                  <div key={i} className={`p-3 rounded-2xl border transition ${p.marcado && !p.yaExiste
                    ? 'bg-white dark:bg-neutral-900 border-purple-200 dark:border-purple-900'
                    : 'bg-slate-50 dark:bg-neutral-900/40 border-slate-200 dark:border-neutral-800 opacity-80'}`}>
                    <div className="flex gap-3">
                      {cuadros.length > 0 && (
                        <button type="button" title="Toca para cambiar la portada"
                          onClick={() => cambiarProducto(i, { cuadro: origen.tipo === 'catalogo' ? siguienteCuadro(p.cuadro, cuadros.length) : p.cuadro == null ? 0 : (p.cuadro + 1) % cuadros.length })}
                          className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-slate-100 dark:bg-neutral-800 cursor-pointer">
                          {p.cuadro != null
                            ? <img src={cuadros[p.cuadro]} alt="" className="w-full h-full object-cover" />
                            : <span className="w-full h-full flex items-center justify-center text-slate-400"><ImagePlus className="w-5 h-5" /></span>}
                          <span className="absolute bottom-0 inset-x-0 text-[0.5625rem] font-bold text-white bg-black/50 text-center">Portada</span>
                        </button>
                      )}
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center gap-2">
                          <input value={p.nombre} onChange={e => cambiarProducto(i, { nombre: e.target.value })} disabled={!!p.yaExiste}
                            className={`${entrada} font-semibold`} />
                          {!p.yaExiste && <IOSToggle id={`crear-prd-${i}`} checked={p.marcado} onChange={v => cambiarProducto(i, { marcado: v })} activeColor="#9333ea" />}
                        </div>
                        {p.yaExiste ? (
                          <button type="button" onClick={() => onAbrirProducto(p.yaExiste!.id)}
                            className="inline-flex items-center gap-1 text-[0.6875rem] font-bold text-purple-700 dark:text-purple-300 cursor-pointer hover:underline">
                            Ya está en tu catálogo como «{p.yaExiste.nombre}» <ExternalLink className="w-3 h-3" />
                          </button>
                        ) : p.marcado && (
                          <>
                            <input inputMode="decimal" value={p.precio} onChange={e => cambiarProducto(i, { precio: e.target.value })} placeholder="Precio"
                              className={`${entrada} ${precioValido(p.precio) ? '' : 'ring-2 ring-amber-400'}`} />
                            <CategoriaDeFila kind="product" value={p.categoria || null} abierta={categoriaAbierta === `p${i}`}
                              onAbrir={() => setCategoriaAbierta(a => (a === `p${i}` ? null : `p${i}`))}
                              onChange={key => { cambiarProducto(i, { categoria: key }); setCategoriaAbierta(null); }} />
                            {p.lalanDice && (
                              <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400"><span className="font-bold text-purple-600 dark:text-purple-300">Lalan dirá:</span> {p.lalanDice}</p>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {origen.tipo === 'video' && origen.video && origen.video.size > VIDEO_SUBE_ENTERO && productosACrear.length > 0 ? (
                  <p className="px-1 text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                    Ese video pesa {Math.round(origen.video.size / 1048576)} MB y la Vitrina acepta hasta 100 MB. Lalan lo leyó igual; para ponerlo en la Vitrina, súbelo más corto desde «Fotos y videos».
                  </p>
                ) : origen.tipo === 'video' && origen.enlace && !/instagr/i.test(origen.enlace) ? null : origen.tipo === 'video' && productosACrear.length > 0 && (
                  <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800">
                    <span className="flex items-center gap-2 text-slate-700 dark:text-neutral-200"><Store className="w-4 h-4 text-purple-500" /> Poner el video en la Vitrina de {productosACrear.length === 1 ? 'este producto' : 'estos productos'}</span>
                    <IOSToggle id="video-en-vitrina" checked={videoEnVitrina} onChange={setVideoEnVitrina} activeColor="#9333ea" />
                  </div>
                )}
              </section>
            )}

            {servicios.length > 0 && (
              <section className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[0.75rem] font-bold text-slate-900 dark:text-white"><Scissors className="w-4 h-4" /> Servicios</h3>
                {servicios.map((s, i) => (
                  <div key={i} className={`p-3 rounded-2xl border ${s.marcado ? 'bg-white dark:bg-neutral-900 border-purple-200 dark:border-purple-900' : 'bg-slate-50 dark:bg-neutral-900/40 border-slate-200 dark:border-neutral-800 opacity-80'}`}>
                    <div className="flex gap-3">
                    {cuadros.length > 0 && s.marcado && (
                      <button type="button" title="Toca para cambiar la portada"
                        onClick={() => cambiarServicio(i, { cuadro: siguienteCuadro(s.cuadro, cuadros.length) })}
                        className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-slate-100 dark:bg-neutral-800 cursor-pointer">
                        {s.cuadro != null
                          ? <img src={cuadros[s.cuadro]} alt="" className="w-full h-full object-cover" />
                          : <span className="w-full h-full flex items-center justify-center text-slate-400"><ImagePlus className="w-5 h-5" /></span>}
                        <span className="absolute bottom-0 inset-x-0 text-[0.5625rem] font-bold text-white bg-black/50 text-center">Portada</span>
                      </button>
                    )}
                    <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <input value={s.nombre} onChange={e => cambiarServicio(i, { nombre: e.target.value })} className={`${entrada} font-semibold`} />
                      <IOSToggle id={`crear-srv-${i}`} checked={s.marcado} onChange={v => cambiarServicio(i, { marcado: v })} activeColor="#9333ea" />
                    </div>
                    {s.marcado && (
                      <input inputMode="decimal" value={s.precio} onChange={e => cambiarServicio(i, { precio: e.target.value })} placeholder="Precio"
                        className={`${entrada} mt-2 ${precioValido(s.precio) ? '' : 'ring-2 ring-amber-400'}`} />
                    )}
                    {s.serviceId && s.marcado && <p className="mt-1 text-[0.6875rem] text-slate-500">Ya lo tienes: se actualiza su precio{s.cuadro != null ? ' (y la foto, si no tiene)' : ''}.</p>}
                    {s.marcado && !s.serviceId && (
                      <div className="mt-2">
                        <CategoriaDeFila kind="service" value={s.categoria} nombreSugerido={s.categoriaNombre} abierta={categoriaAbierta === `s${i}`}
                          onAbrir={() => setCategoriaAbierta(a => (a === `s${i}` ? null : `s${i}`))}
                          onChange={key => { cambiarServicio(i, { categoria: key, categoriaNombre: null }); setCategoriaAbierta(null); }} />
                      </div>
                    )}
                    </div>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {error && <p className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">{error}</p>}

            <div className="sticky bottom-0 pt-2 bg-gradient-to-t from-white dark:from-neutral-900 via-white/95 dark:via-neutral-900/95 to-transparent flex items-center gap-2">
              <button type="button" onClick={empezarDeNuevo} className="px-4 py-2.5 rounded-full border border-slate-200 dark:border-neutral-700 font-bold text-slate-600 dark:text-neutral-300 cursor-pointer">Otro</button>
              <button type="button" onClick={() => void crear()} disabled={!total || !!faltanPrecios || creando}
                className="flex-1 py-2.5 rounded-full bg-[var(--primary)] text-white font-bold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2">
                {creando ? <><Loader2 className="w-4 h-4 animate-spin" /> Creando…</>
                  : faltanPrecios ? `Falta el precio de ${faltanPrecios}`
                  : total ? `Crear ${total}` : 'Marca lo que quieres crear'}
              </button>
            </div>
          </>
        )}
      </div>
    </IOSModal>
  );
};
