import React, { useState, useEffect, useCallback } from 'react';
import { Aparecer, ChipsFiltro, ListaAnimada } from '../components/ui/movimiento';
import { AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Scissors,
  HeartHandshake,
  Footprints,
  ShoppingBag,
  Plus,
  Bot,
  DollarSign,
  Tag,
  Clock,
  Package,
  Layers,
  Edit2,
  PackagePlus,
  Check,
  Search,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  X,
  Eye,
  MapPin,
  Truck,
  Archive,
} from 'lucide-react';
import { RecibirMercancia, type ProductoARecibir } from '../components/inventario/RecibirMercancia';
import { ProveedoresDelProducto } from '../components/compras/ProveedoresDelProducto';
import { comprasApi } from '../services/compras';
import { SedeDelStock, useSedeDelStock } from '../components/inventario/SedeDelStock';
import { RecibirFactura } from '../components/inventario/RecibirFactura';
import { useApp, ServiceIngredient, type CambioDeGaleria } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { LineaDeReceta, ModoPrecioAsistente, PriceTier, ProductCategory, SalonProduct, SalonService, ServiceCategory } from '../types';

/** Cómo se maneja un producto: se vende tal cual, se prepara con receta, o es un insumo */
type TipoDeProducto = 'venta' | 'preparado' | 'insumo';
const TIPOS_DE_PRODUCTO: { id: TipoDeProducto; label: string; emoji: string; ayuda: string }[] = [
  { id: 'venta', label: 'Se vende tal cual', emoji: '🛍️', ayuda: 'Tiene existencias: un champú, una botella de agua.' },
  { id: 'preparado', label: 'Se prepara al momento', emoji: '🧑‍🍳', ayuda: 'Una picadera, un coctel, un café con leche. No tiene existencias: al servirlo salen sus ingredientes.' },
  { id: 'insumo', label: 'Insumo', emoji: '🧺', ayuda: 'Se compra y se cuenta, pero solo entra en recetas: el salchichón, la leche, el ron. No se vende suelto ni lo ofrece Lalan.' },
];
const tipoDe = (f: { preparedToOrder: boolean; supplyOnly: boolean }): TipoDeProducto => (f.preparedToOrder ? 'preparado' : f.supplyOnly ? 'insumo' : 'venta');
import { IOSHeader } from '../components/ui/IOSHeader';
import { IOSModal } from '../components/ui/IOSModal';
import { SeccionHoja, SeccionesHoja } from '../components/ui/SeccionHoja';
import { IOSToggle } from '../components/ui/IOSToggle';
import { IOSSegmentedControl } from '../components/ui/IOSSegmentedControl';
import { PageContent } from '../components/ui/PageContent';
import { SelectorDeCategoria } from '../components/catalogo/SelectorDeCategoria';
import { QuienLoHace } from '../components/catalogo/QuienLoHace';
import { RecetaDelPreparado, costoDePorcion } from '../components/catalogo/RecetaDelPreparado';
import { GananciaDelPreparado } from '../components/catalogo/GananciaDelPreparado';
import { PASTILLA_DE_NIVEL, nivelDeGanancia } from '../utils/ganancia';
import { QueDiceLalan } from '../components/catalogo/QueDiceLalan';
import { CatalogoALalan } from '../components/catalogo/CatalogoALalan';
import { hayEnlacePendiente } from '../utils/canva';
import { ArchivadosCatalogo } from '../components/catalogo/ArchivadosCatalogo';
import { AvisoQuitarLosQueNoHaces, QuitarLosQueNoHaces } from '../components/catalogo/QuitarLosQueNoHaces';
import { useConfirmar } from '../components/ui/ModalConfirmar';
import { FotoSugerida } from '../components/catalogo/FotoSugerida';
import { QueProductoEs, type VinculoPendiente } from '../components/catalogo/QueProductoEs';
import { RiesgosDeReceta } from '../components/catalogo/RiesgosDeReceta';
import { saberProductosApi } from '../services/saberProductos';
import { MonedaDelPrecio } from '../components/catalogo/MonedaDelPrecio';
import { useDinero } from '../hooks/useDinero';
import { OfertasCatalogo } from '../components/catalogo/OfertasCatalogo';
import { AvisoSedeActiva } from '../components/ui/AvisoSedeActiva';
import { CopiarASede, EtiquetaSede } from '../components/ui/CopiarASede';
import { ServicioEnSedes, agruparPorSede } from '../components/catalogo/ServicioEnSedes';
import { VariantesDePrecio, preciosDeSedesDesde, preciosParaGuardar, type PreciosDeSedes } from '../components/catalogo/VariantesDePrecio';
import { useSedeActiva } from '../context/SedeActivaContext';
import { AvisoSinFoto, FotoDeGaleria, FotosDelCatalogo, MiniaturaCatalogo, fotosGuardadas } from '../components/catalogo/FotoDelCatalogo';
import { usePlan } from '../context/PlanContext';
import { CampoNumero } from '../components/ui/CampoNumero';
import { useEncuadres } from '../hooks/useEncuadres';
import { BotonEnlaceDirecto, HojaEnlaceDirecto, type PedidoDeEnlace } from '../components/catalogo/EnlaceParaCompartir';
import { COLOR_ASISTENTE, InterruptorDeCatalogo, SaleEnVitrina, VitrinaEnFormulario, type ModoPrecioVitrina } from '../components/catalogo/SaleEnVitrina';
import { BotonDeTarjeta, OpcionesDeTarjeta, PrecioDeTarjeta, TarjetaCatalogo, opcionesDe } from '../components/catalogo/TarjetaCatalogo';

/**
 * Sube, en orden, las fotos que se eligieron antes de crear el artículo.
 * Devuelve el motivo si alguna falló (las que ya subieron se quedan).
 */
async function subirFotos(fotos: FotoDeGaleria[], subir: (cambio: CambioDeGaleria) => Promise<unknown>): Promise<string | null> {
  for (const f of fotos) {
    try { await subir(f.archivo ? { video: f.archivo } : { agregar: f.url }); } catch (e: any) { return e?.message ?? `Un${f.archivo ? ' video' : 'a foto'} no se pudo subir.`; }
  }
  return null;
}

/** Un video elegido antes de crear el artículo: se ve desde el teléfono y se sube al crearlo */
const videoPendiente = (archivo: File, n: number): FotoDeGaleria => {
  const url = URL.createObjectURL(archivo);
  return { clave: `nueva-${Date.now()}-${n}`, url, video: url, archivo };
};

export const CatalogScreen: React.FC = () => {
  // Cómo acomodó la dueña cada foto: igual en la lista, en el formulario y en la Vitrina
  const { encuadres, guardar: guardarEncuadre, videos, cargarVideos } = useEncuadres();
  const {
    services,
    addService,
    updateService,
    deleteService,
    toggleServiceAi,
    copiarServicio,
    ponerEspecialistasServicio,
    preciosServicioEnSedes,
    preciosProductoEnSedes,
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    usarPrecioDelSalon,
    toggleProductAi,
    showToast,
    loadIngredients,
    saveIngredients,
    catalogDeepLink,
    clearCatalogDeepLink,
    categoriasDe,
    categoriaPorClave,
    guardarRecetaProducto,
    galeriaServicio,
    galeriaProducto,
    settings,
    updateSettings,
  } = useApp();
  const { varias: variasSedes, actual: sedeActual, sedes: sedesDelSalon } = useSedeActiva();
  const sedeDelStockInicial = useSedeDelStock();
  /** El servicio o producto cuyo link para compartir está abierto */
  const [enlaceDe, setEnlaceDe] = useState<PedidoDeEnlace | null>(null);
  /* Recibir mercancía (lotes con vencimiento) */
  const [recibiendo, setRecibiendo] = useState<ProductoARecibir | null>(null);
  /** A quién se le compra cada producto (Compras): el chip de la tarjeta y su hoja */
  const [proveedoresDe, setProveedoresDe] = useState<Record<string, { cuantos: number; preferido: string | null }>>({});
  const [conProveedores, setConProveedores] = useState<{ id: string; name: string; unit?: string } | null>(null);
  const cargarProveedores = useCallback(() => {
    comprasApi.resumenProductos().then(setProveedoresDe).catch(() => setProveedoresDe({}));
  }, []);
  const [cargandoFactura, setCargandoFactura] = useState(false);
  const { base, dinero, enSuMoneda, esExtranjera, enBase } = useDinero();
  const iconoCategoria = (kind: 'service' | 'product', key: string) => categoriaPorClave(kind, key)?.icon || '✨';
  // Abierto solo si se volvió de conectar Canva con un diseño a medio leer
  const [catalogoALalan, setCatalogoALalan] = useState(hayEnlacePendiente);
  /** «Quitar los que no haces»: elegir varios servicios y archivarlos juntos */
  const [limpiando, setLimpiando] = useState(false);
  const primeraCategoria = (kind: 'service' | 'product') => {
    const c = categoriasDe(kind)[0];
    return { category: c?.key ?? '', categoryName: c?.name ?? '' };
  };
  const { currentUser } = useAuth();
  const { tieneModulo } = usePlan();
  const conCompras = tieneModulo('compras');
  useEffect(() => { if (conCompras) cargarProveedores(); }, [conCompras, cargarProveedores]);

  const [activeTab, setActiveTab] = useState<'services' | 'products' | 'ofertas' | 'archivados'>('services');
  const { confirmar, modalConfirmar } = useConfirmar();

  /**
   * Archivar, nunca borrar: sus ventas, citas, compras y recetas siguen
   * enteras y vuelve desde la pestaña «Archivados».
   */
  const archivar = async (tipo: 'servicio' | 'producto', id: string, nombre: string, soloAqui = false) => {
    const ok = await confirmar({
      titulo: soloAqui && sedeActual ? `¿Quitar «${nombre}» de ${sedeActual.name}?` : `¿Archivar «${nombre}»?`,
      mensaje: soloAqui && sedeActual
        ? `Deja de ofrecerse en ${sedeActual.name}; las demás sedes lo siguen ofreciendo. Su historial se guarda y lo devuelves desde «Archivados».`
        : `Sale del catálogo, la Vitrina${tipo === 'producto' ? ', la caja' : ''} y los chats de ${settings.aiAgentName || 'Lalan'}. Sus ventas y citas se guardan enteras y lo devuelves cuando quieras desde «Archivados».`,
      textoConfirmar: soloAqui ? 'Quitar de esta sede' : 'Archivar',
      icono: <Archive className="w-7 h-7" aria-hidden="true" />,
    });
    if (!ok) return;
    try {
      if (tipo === 'servicio') await deleteService(id); else await deleteProduct(id);
      showToast('Archivado', `«${nombre}» está en la pestaña Archivados`, 'success');
    } catch (e: any) {
      showToast('No se pudo archivar', e?.message || 'Intenta de nuevo.', 'warning');
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Modals
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [isSavingService, setIsSavingService] = useState(false);
  const [serviceApiError, setServiceApiError] = useState('');
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productApiError, setProductApiError] = useState('');
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  /** «Quién lo hace»: las especialistas marcadas ([] = decide la zona) */
  const [quienes, setQuienes] = useState<string[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  /** Producto nuevo: qué genérico eligió la dueña (se guarda después de crearlo) */
  const [vinculoNuevo, setVinculoNuevo] = useState<VinculoPendiente | null>(null);
  // La foto elegida para algo que todavía no existe: se sube al crearlo
  // Las fotos elegidas antes de crear el artículo: se suben al crearlo
  const [fotosNuevoServicio, setFotosNuevoServicio] = useState<FotoDeGaleria[]>([]);
  const [fotosNuevoProducto, setFotosNuevoProducto] = useState<FotoDeGaleria[]>([]);

  // ── Ingredient state ──────────────────────────────────────────────────────
  const [serviceModalTab, setServiceModalTab] = useState<'config' | 'recipe'>('config');
  const [ingredients, setIngredients] = useState<ServiceIngredient[]>([]);
  const [ingredientPickerProductId, setIngredientPickerProductId] = useState('');
  const [ingredientQty, setIngredientQty] = useState('1');
  const [ingredientUnit, setIngredientUnit] = useState('unit');
  const [ingredientNotes, setIngredientNotes] = useState('');
  const [isSavingIngredients, setIsSavingIngredients] = useState(false);

  // Precios de cada sede (solo en "Todas las sedes" con varias sedes)
  const [servicioPorSede, setServicioPorSede] = useState<PreciosDeSedes | null>(null);
  const [productoPorSede, setProductoPorSede] = useState<PreciosDeSedes | null>(null);
  // La sede de los precios que se editan cuando no se ven todas: la activa o la de la copia
  const [sedeDelServicio, setSedeDelServicio] = useState<typeof sedeActual>(null);

  // Form State for Service
  const [serviceForm, setServiceForm] = useState<{
    name: string;
    category: ServiceCategory;
    categoryName: string;
    price: number;
    durationMinutes: number;
    icon: string;
    color: string;
    description: string;
    lalanDice: string;
    aiAvailable: boolean;
    priceTiers: PriceTier[];
    currencyCode: string;
    aiPrecio: ModoPrecioAsistente;
    enVitrina: boolean;
    vitrinaPrecio: ModoPrecioVitrina;
  }>({
    name: '',
    category: 'nails',
    categoryName: 'Uñas & Manicura',
    price: 35,
    durationMinutes: 60,
    icon: 'Sparkles',
    color: '#e11d48',
    description: '',
    lalanDice: '',
    aiAvailable: true,
    priceTiers: [
      { id: 'tier_1', name: 'Precio Estándar / Regular', price: 35, isDefault: true, description: 'Servicio completo estándar' },
    ],
    currencyCode: '',
    aiPrecio: 'exacto',
    enVitrina: true,
    vitrinaPrecio: 'exacto',
  });

  // Form State for Product
  const [productForm, setProductForm] = useState<{
    name: string;
    category: ProductCategory;
    categoryName: string;
    sku: string;
    basePrice: number;
    stock: number;
    unit: string;
    unitQty: string;
    unitQtyUnit: string;
    description: string;
    lalanDice: string;
    aiAvailable: boolean;
    priceTiers: PriceTier[];
    costPrice: string;
    minStock: string;
    alertThreshold: string;
    hasLotTracking: boolean;
    lotStrategy: 'FEFO' | 'FIFO';
    preparedToOrder: boolean;
    supplyOnly: boolean;
    receta: LineaDeReceta[];
    /** Preparados: «otros por porción», en la moneda del salón */
    extraCostPerServing: string;
    currencyCode: string;
    enVitrina: boolean;
    vitrinaPrecio: ModoPrecioVitrina;
  }>({
    name: '',
    category: 'nailcare',
    categoryName: 'Cuidado de Uñas',
    sku: 'PROD-',
    basePrice: 20,
    stock: 0,
    unit: 'unit',
    unitQty: '',
    unitQtyUnit: 'ml',
    description: '',
    lalanDice: '',
    aiAvailable: true,
    priceTiers: [
      { id: 'ptier_1', name: 'Precio Venta Público (PVP)', price: 20, isDefault: true, description: 'Venta individual estándar' },
    ],
    costPrice: '',
    minStock: '',
    alertThreshold: '',
    hasLotTracking: false,
    lotStrategy: 'FEFO',
    preparedToOrder: false,
    supplyOnly: false,
    receta: [],
    extraCostPerServing: '',
    currencyCode: '',
    enVitrina: true,
    vitrinaPrecio: 'exacto',
  });

  // Filtered Services
  const filteredServices = services.filter(s => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.description && s.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCat = selectedCategory === 'all' || s.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  // En "Todas las sedes" cada servicio sale una vez, con el precio de cada sede
  const enTodasSedes = variasSedes && !sedeActual;
  const serviciosEnLista = enTodasSedes
    ? agruparPorSede(filteredServices)
    : filteredServices.map(s => ({ principal: s, copias: [] as typeof filteredServices }));

  // Filtered Products
  const filteredProducts = products.filter(p => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  // La foto del servicio que se edita y dónde vale: la de una copia es de su sede;
  // puesta dentro de una sede queda solo en ella; en "Todas las sedes", de todas
  const servicioEnEdicion = editingServiceId ? services.find(s => s.id === editingServiceId) : undefined;
  const sedeDeLaFotoDelServicio = !variasSedes ? null
    : servicioEnEdicion?.locationId ? (sedesDelSalon.find(x => x.id === servicioEnEdicion.locationId)?.name ?? 'Otra sede')
    : sedeActual ? `Solo ${sedeActual.name}`
    : 'Todas las sedes';
  // Lo que se ofrece y aún no tiene foto (los insumos no se venden: no cuentan)
  const serviciosSinFoto = services.filter(s => !s.fotoId).length;
  const productosSinFoto = products.filter(p => !p.fotoId && !p.supplyOnly).length;

  // Count AI enabled items
  const aiEnabledServicesCount = services.filter(s => s.aiAvailable).length;
  const aiEnabledProductsCount = products.filter(p => p.aiAvailable).length;

  const handleOpenAddService = () => {
    setEditingServiceId(null);
    const tiersIniciales: PriceTier[] = [
      { id: `tier_${Date.now()}_1`, name: 'Precio Estándar', price: 35, isDefault: true, description: 'Servicio completo' },
      // Un precio para clientas VIP no se le ofrece a cualquiera: la asistente no lo dice
      { id: `tier_${Date.now()}_2`, name: 'VIP', price: 30, description: 'Para clientas VIP (lista de precios VIP)', aiOfrece: false },
    ];
    setServiceForm({
      name: '',
      ...primeraCategoria('service'),
      currencyCode: base,
      price: 35,
      durationMinutes: 60,
      icon: 'Sparkles',
      color: '#e11d48',
      description: '',
      lalanDice: '',
      aiAvailable: true,
      priceTiers: tiersIniciales,
      aiPrecio: 'exacto',
      enVitrina: true,
      vitrinaPrecio: 'exacto',
    });
    setSedeDelServicio(sedeActual);
    setQuienes([]);
    // En "Todas las sedes" se elige desde ya qué cobra cada sede
    setServicioPorSede(variasSedes && !sedeActual ? preciosDeSedesDesde(tiersIniciales, sedesDelSalon, {}) : null);
    setFotosNuevoServicio([]);
    setServiceModalTab('config');
    setIngredients([]);
    setIngredientPickerProductId('');
    setIngredientQty('1');
    setIngredientUnit('unit');
    setIngredientNotes('');
    setShowServiceModal(true);
  };

  const handleOpenEditService = (service: SalonService) => {
    setEditingServiceId(service.id);
    setQuienes(service.especialistaIds ?? []);
    setServiceForm({
      name: service.name,
      currencyCode: service.currencyCode ?? base,
      category: service.category,
      categoryName: service.categoryName,
      price: service.price,
      durationMinutes: service.durationMinutes,
      icon: service.icon,
      color: service.color,
      description: service.description || '',
      lalanDice: service.lalanDice || '',
      aiAvailable: service.aiAvailable,
      priceTiers: (() => {
        const valid = (service.priceTiers ?? []).filter((t: any) => t && typeof t === 'object' && !Array.isArray(t));
        return valid.length > 0 ? valid : [{ id: `tier_${Date.now()}`, name: 'Precio Base', price: service.price, isDefault: true }];
      })(),
      aiPrecio: service.aiPrecio ?? 'exacto',
      enVitrina: service.enVitrina !== false,
      vitrinaPrecio: service.vitrinaPrecio ?? 'exacto',
    });
    // En "Todas las sedes", un servicio de la cadena muestra qué cobra cada sede (sus copias)
    if (variasSedes && !sedeActual && !service.locationId) {
      const copias = services.filter(x => x.locationId && x.name.trim().toLowerCase() === service.name.trim().toLowerCase());
      const propias: Record<string, PriceTier[]> = {};
      for (const c of copias) propias[c.locationId!] = (c.priceTiers?.length ? c.priceTiers : [{ id: 'base', name: 'Precio Base', price: c.price }]) as PriceTier[];
      const tiers = (service.priceTiers ?? []).filter((t: any) => t && typeof t === 'object' && !Array.isArray(t)) as PriceTier[];
      setServicioPorSede(preciosDeSedesDesde(tiers.length ? tiers : [{ id: `tier_${Date.now()}`, name: 'Precio Base', price: service.price, isDefault: true }], sedesDelSalon, propias, service.ocultoEn ?? []));
      setSedeDelServicio(null);
    } else {
      setServicioPorSede(null);
      setSedeDelServicio(sedeActual ?? sedesDelSalon.find(x => x.id === service.locationId) ?? null);
    }
    setServiceModalTab('config');
    setIngredients([]);
    setIngredientPickerProductId('');
    setIngredientQty('1');
    setIngredientUnit('unit');
    setIngredientNotes('');
    // Load existing ingredients async
    loadIngredients(service.id).then(setIngredients).catch(() => {});
    setShowServiceModal(true);
  };

  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    setVinculoNuevo(null);
    setProductForm({
      name: '',
      ...primeraCategoria('product'),
      currencyCode: base,
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      basePrice: 20,
      stock: 0,
      unit: 'unit',
      unitQty: '',
      unitQtyUnit: 'ml',
      description: '',
      lalanDice: '',
      aiAvailable: true,
      priceTiers: [
        { id: `ptier_${Date.now()}_1`, name: 'Precio Venta al Público (PVP)', price: 20, isDefault: true },
        { id: `ptier_${Date.now()}_2`, name: 'Precio con Cita / Descuento', price: 15, description: 'Comprando en el salón' },
      ],
      costPrice: '',
      minStock: '',
      alertThreshold: '',
      hasLotTracking: false,
      lotStrategy: 'FEFO',
      preparedToOrder: false,
      supplyOnly: false,
      receta: [],
      extraCostPerServing: '',
      enVitrina: true,
      vitrinaPrecio: 'exacto',
    });
    setProductoPorSede(null);
    setFotosNuevoProducto([]);
    setShowProductModal(true);
  };

  const handleOpenEditProduct = (product: SalonProduct) => {
    setEditingProductId(product.id);
    setProductForm({
      name: product.name,
      currencyCode: product.currencyCode ?? base,
      category: product.category,
      categoryName: product.categoryName,
      sku: product.sku,
      basePrice: product.basePrice,
      stock: product.stock,
      unit: product.unit ?? 'unit',
      unitQty: product.unitQty != null ? String(product.unitQty) : '',
      unitQtyUnit: product.unitQtyUnit ?? 'ml',
      description: product.description,
      lalanDice: product.lalanDice || '',
      aiAvailable: product.aiAvailable,
      priceTiers: (() => {
        const valid = (product.priceTiers ?? []).filter((t: any) => t && typeof t === 'object' && !Array.isArray(t));
        return valid.length > 0 ? valid : [{ id: `ptier_${Date.now()}`, name: 'Precio PVP', price: product.basePrice, isDefault: true }];
      })(),
      costPrice: product.costPrice != null ? String(product.costPrice) : '',
      minStock: product.minStock != null ? String(product.minStock) : '',
      alertThreshold: product.alertThreshold != null ? String(product.alertThreshold) : '',
      hasLotTracking: product.hasLotTracking ?? false,
      lotStrategy: product.lotStrategy ?? 'FEFO',
      preparedToOrder: !!product.preparedToOrder,
      supplyOnly: !!product.supplyOnly,
      receta: product.receta ?? [],
      extraCostPerServing: product.extraCostPerServing ? String(product.extraCostPerServing) : '',
      enVitrina: product.enVitrina !== false,
      vitrinaPrecio: product.vitrinaPrecio ?? 'exacto',
    });
    // En "Todas las sedes" se ve y se cambia lo que cobra cada sede
    if (variasSedes && !sedeActual) {
      const tiers = (product.priceTiers ?? []).filter((t: any) => t && typeof t === 'object' && !Array.isArray(t)) as PriceTier[];
      const salon = tiers.length ? tiers : [{ id: 'pvp', name: 'Precio PVP', price: product.basePrice, isDefault: true }];
      const propias: Record<string, PriceTier[]> = {};
      for (const x of product.preciosPorSede ?? []) {
        propias[x.locationId] = x.priceTiers?.length
          ? x.priceTiers
          : salon.map((t, i) => (i === 0 ? { ...t, price: x.basePrice } : t));
      }
      setProductoPorSede(preciosDeSedesDesde(salon, sedesDelSalon, propias, [], false));
    } else {
      setProductoPorSede(null);
    }
    setShowProductModal(true);
  };

  // Deep-link desde Dashboard: abrir servicio/producto directo en la pestaña solicitada
  useEffect(() => {
    if (!catalogDeepLink) return;
    // Al abrir la app desde un aviso, el catálogo puede no haber llegado todavía: espera a que llegue
    if ((catalogDeepLink.serviceId && !services.length) || (catalogDeepLink.productId && !products.length)) return;
    if (catalogDeepLink.serviceId) {
      const svc = services.find(s => s.id === catalogDeepLink.serviceId);
      if (svc) {
        handleOpenEditService(svc);
        if (catalogDeepLink.tab === 'recipe') {
          setTimeout(() => setServiceModalTab('recipe'), 50);
        }
      }
    } else if (catalogDeepLink.productId) {
      const prod = products.find(p => p.id === catalogDeepLink.productId);
      if (prod) handleOpenEditProduct(prod);
    }
    clearCatalogDeepLink();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogDeepLink, services.length, products.length]);

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.name.trim()) return;
    setServiceApiError('');
    setIsSavingService(true);
    try {
      if (editingServiceId) {
        // Antes de editar: dentro de una sede, editar separa su copia y el del salón deja de verse aquí
        const antes = servicioEnEdicion?.especialistaIds ?? [];
        if (antes.length !== quienes.length || quienes.some(q => !antes.includes(q))) await ponerEspecialistasServicio(editingServiceId, quienes);
        await updateService(editingServiceId, {
          name: serviceForm.name,
          category: serviceForm.category,
          categoryName: serviceForm.categoryName,
          currencyCode: serviceForm.currencyCode || base,
          price: serviceForm.price,
          durationMinutes: serviceForm.durationMinutes,
          description: serviceForm.description,
          lalanDice: serviceForm.lalanDice,
          aiAvailable: serviceForm.aiAvailable,
          priceTiers: serviceForm.priceTiers,
          aiPrecio: serviceForm.aiPrecio,
          enVitrina: serviceForm.enVitrina,
          vitrinaPrecio: serviceForm.vitrinaPrecio,
        });
        if (servicioPorSede) await preciosServicioEnSedes(editingServiceId, preciosParaGuardar(serviceForm.priceTiers, sedesDelSalon, servicioPorSede));
        // Save ingredients if on recipe tab or if ingredients were loaded
        if (editingServiceId) {
          setIsSavingIngredients(true);
          try {
            await saveIngredients(editingServiceId, ingredients.map(i => ({
              productId: i.productId,
              quantity: i.quantity,
              unit: i.unit,
              notes: i.notes,
            })));
          } catch (_) { /* non-fatal */ } finally {
            setIsSavingIngredients(false);
          }
        }
        showToast('Servicio actualizado', serviceForm.name, 'success');
      } else {
        const creado = await addService({
          name: serviceForm.name,
          category: serviceForm.category,
          categoryName: serviceForm.categoryName,
          currencyCode: serviceForm.currencyCode || base,
          price: serviceForm.price,
          durationMinutes: serviceForm.durationMinutes,
          icon: serviceForm.icon,
          color: serviceForm.color,
          description: serviceForm.description,
          lalanDice: serviceForm.lalanDice,
          aiAvailable: serviceForm.aiAvailable,
          priceTiers: serviceForm.priceTiers,
          aiPrecio: serviceForm.aiPrecio,
          enVitrina: serviceForm.enVitrina,
          vitrinaPrecio: serviceForm.vitrinaPrecio,
        });
        if (servicioPorSede) await preciosServicioEnSedes(creado.id, preciosParaGuardar(serviceForm.priceTiers, sedesDelSalon, servicioPorSede));
        if (quienes.length) await ponerEspecialistasServicio(creado.id, quienes);
        // El servicio ya quedó creado: si una foto falla, se avisa y se puede poner después
        const fallo = await subirFotos(fotosNuevoServicio, (c) => galeriaServicio(creado.id, c));
        if (fotosNuevoServicio.some(f => f.archivo)) void cargarVideos();
        if (fallo) showToast('El servicio se creó con fotos de menos', `${fallo} Ponlas desde Editar.`, 'warning');
        showToast('Servicio creado', serviceForm.name, 'success');
      }
      setShowServiceModal(false);
    } catch (err: any) {
      setServiceApiError(err?.message ?? 'Error al guardar. Intenta de nuevo.');
    } finally {
      setIsSavingService(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) return;
    setProductApiError('');
    // Las existencias iniciales entran en una sede: con varias, hay que decir cuál
    if (!editingProductId && !productForm.preparedToOrder && productForm.stock > 0 && sedeDelStockInicial.falta) {
      setProductApiError('Elige en qué sede está la cantidad inicial.');
      return;
    }
    setIsSavingProduct(true);
    try {
      const productPayload = {
        name: productForm.name,
        category: productForm.category,
        categoryName: productForm.categoryName,
        currencyCode: productForm.currencyCode || base,
        sku: productForm.sku,
        basePrice: productForm.basePrice,
        stock: productForm.stock,
        unit: productForm.unit,
        unitQty: productForm.unitQty !== '' ? Number(productForm.unitQty) : undefined,
        unitQtyUnit: productForm.unitQty !== '' ? productForm.unitQtyUnit : undefined,
        description: productForm.description,
        lalanDice: productForm.lalanDice,
        aiAvailable: productForm.aiAvailable,
        priceTiers: productForm.priceTiers,
        enVitrina: productForm.enVitrina,
        vitrinaPrecio: productForm.vitrinaPrecio,
        costPrice: productForm.costPrice !== '' ? Number(productForm.costPrice) : undefined,
        minStock: productForm.minStock !== '' ? Number(productForm.minStock) : undefined,
        alertThreshold: productForm.alertThreshold !== '' ? Number(productForm.alertThreshold) : undefined,
        hasLotTracking: productForm.hasLotTracking,
        lotStrategy: productForm.lotStrategy,
        preparedToOrder: productForm.preparedToOrder,
        supplyOnly: productForm.supplyOnly,
        // Solo cuenta en lo preparado; vacío = nada
        ...(productForm.preparedToOrder ? { extraCostPerServing: Number(productForm.extraCostPerServing) || 0 } : {}),
      };
      let id = editingProductId;
      if (editingProductId) {
        await updateProduct(editingProductId, productPayload);
        if (productoPorSede) await preciosProductoEnSedes(editingProductId, preciosParaGuardar(productForm.priceTiers, sedesDelSalon, productoPorSede));
      } else {
        id = (await addProduct(productPayload, sedeDelStockInicial.sede)).id;
        const nuevo = id;
        const fallo = await subirFotos(fotosNuevoProducto, (c) => galeriaProducto(nuevo, c));
        if (fotosNuevoProducto.some(f => f.archivo)) void cargarVideos();
        if (fallo) showToast('El producto se creó con fotos de menos', `${fallo} Ponlas desde Editar.`, 'warning');
        if (vinculoNuevo?.productoConocidoId) await saberProductosApi.vincular(nuevo, vinculoNuevo).catch(() => undefined);
      }
      // La receta va aparte: necesita que el producto ya exista
      if (productForm.preparedToOrder && id) {
        await guardarRecetaProducto(id, productForm.receta.filter(l => l.quantity > 0));
      }
      showToast(editingProductId ? 'Producto actualizado' : 'Producto creado', productForm.name, 'success');
      setShowProductModal(false);
    } catch (err: any) {
      setProductApiError(err?.message ?? 'Error al guardar. Intenta de nuevo.');
    } finally {
      setIsSavingProduct(false);
    }
  };


  return (
    <div id="catalog-screen" className="flex-1 w-full h-full flex flex-col overflow-hidden">
      <IOSHeader
        title="Catálogo"
        subtitle={
          activeTab === 'services'
            ? `${services.length} servicios disponibles`
            : activeTab === 'ofertas' ? 'Combos de varios servicios a un precio'
            : activeTab === 'archivados' ? 'Lo que sacaste del catálogo, con su historial'
            : `${products.length} productos registrados`
        }
        rightAction={activeTab === 'ofertas' || activeTab === 'archivados' ? undefined :
          <button
            onClick={activeTab === 'services' ? handleOpenAddService : handleOpenAddProduct}
            className="w-8 h-8 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shadow-sm ios-touch cursor-pointer hover:opacity-90 transition"
            title={activeTab === 'services' ? 'Nuevo Servicio' : 'Nuevo Producto'}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        }
      />

      <PageContent className="space-y-3.5">
        {/* Main Segmented Control: Servicios vs Productos */}
        <IOSSegmentedControl
          id="catalog-tab-selector"
          options={[
            { id: 'services', label: '💅 Servicios & Tarifas' },
            { id: 'products', label: '🛍️ Productos & Stock' },
            { id: 'ofertas', label: '🎁 Ofertas' },
            { id: 'archivados', label: '🗄️ Archivados' },
          ]}
          value={activeTab}
          onChange={val => {
            setActiveTab(val as any);
            setSelectedCategory('all');
          }}
        />

        {/* Servicios que nunca se han usado (los que marcó al configurar y no hace): se dice arriba, con el botón para quitarlos */}
        {activeTab === 'services' && <AvisoQuitarLosQueNoHaces cuantosServicios={services.length} onAbrir={() => setLimpiando(true)} />}

        {activeTab !== 'ofertas' && activeTab !== 'archivados' && (<>
        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={
              activeTab === 'services'
                ? 'Buscar servicio por nombre o técnica...'
                : 'Buscar producto por nombre, SKU o marca...'
            }
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] shadow-xs"
          />
        </div>

        {/* Category Pills */}
        <ChipsFiltro
          valor={selectedCategory}
          onCambio={setSelectedCategory}
          opciones={[
            { id: 'all', label: activeTab === 'services' ? 'Todos los servicios' : 'Todos los productos' },
            ...categoriasDe(activeTab === 'services' ? 'service' : 'product').map(c => ({ id: c.key, label: `${c.icon ?? ''} ${c.name}`.trim() })),
          ]}
        />

        {/* Informative AI Bot Sync Banner */}
        <div className="p-3 rounded-2xl bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-rose-500/10 border border-purple-500/20 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white text-[0.75rem]">
                Sincronización con Bot IA Meta
              </h4>
              <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                Los servicios con el interruptor 🤖 activo se ofrecen en WhatsApp, IG y Messenger, con las variantes que marques para la asistente y el precio como elijas en cada uno (exacto, «desde» o sin precio).
              </p>
            </div>
          </div>
        </div>

        {/* Sugerencias de «Qué dice Lalan» en las fichas: es de todo el salón, como el catálogo */}
        <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[0.75rem] font-bold text-slate-900 dark:text-white">
              Sugerencias de {settings.aiAgentName || 'Lalan'} en las fichas
            </div>
            <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
              Al crear o editar un producto o servicio con «Qué dice {settings.aiAgentName || 'Lalan'}» vacío, te propone el texto sola.
              Cada sugerencia consume IA; apagado, solo te sugiere cuando se lo pides.
            </p>
          </div>
          <IOSToggle
            id="toggle-sugerencias-fichas"
            checked={settings.lalanSugiereFichas !== false}
            onChange={val => updateSettings({ lalanSugiereFichas: val })}
            activeColor="#9333ea"
          />
        </div>
        </>)}

        {activeTab === 'ofertas' && <OfertasCatalogo servicios={services} />}
        {activeTab === 'archivados' && <ArchivadosCatalogo />}

        {/* Lo que la dueña ya tiene (un video, su catálogo impreso, un PDF): Lalan lo convierte en productos y servicios */}
        {activeTab !== 'ofertas' && activeTab !== 'archivados' && (
          <button
            type="button"
            onClick={() => setCatalogoALalan(true)}
            className="w-full flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-purple-500/10 via-fuchsia-500/10 to-amber-400/10 border border-purple-300/50 dark:border-purple-800 text-left ios-touch cursor-pointer hover:border-purple-500"
          >
            <span className="p-2 rounded-xl bg-purple-600 text-white"><Sparkles className="w-4 h-4" /></span>
            <span className="flex-1">
              <span className="block text-[0.8125rem] font-bold text-slate-900 dark:text-white">Pásale a Lalan tu catálogo</span>
              <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">Un video, fotos de tu catálogo impreso o un PDF: Lalan crea los productos y servicios, con su precio si lo trae</span>
            </span>
          </button>
        )}

        {/* SERVICES LIST */}
        {activeTab === 'services' && (
          <div className="space-y-3">
            <AvisoSedeActiva
              que="Los servicios y precios de abajo son de esta sede: lo que cambies aquí queda solo en ella."
              enTodas="Estás viendo los servicios de todas las sedes. Un cambio aquí llega a todas las sedes que no tengan su propio precio. Para cambiar una sola sede, elígela:"
            />
            <AvisoSinFoto cuantos={serviciosSinFoto} que="servicio" />
            {filteredServices.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center p-6 bg-white dark:bg-neutral-900 rounded-2xl border border-dashed border-slate-300 dark:border-neutral-800">
                <Sparkles className="w-10 h-10 text-slate-300 dark:text-neutral-700 mb-2" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No hay servicios registrados
                </h4>
                <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1 max-w-xs">
                  Crea tu primer servicio con su tabla de precios multinivel.
                </p>
                <button
                  onClick={handleOpenAddService}
                  className="mt-4 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold ios-touch cursor-pointer"
                >
                  + Agregar Servicio
                </button>
              </div>
            ) : (
              <ListaAnimada clave={`servicios-${selectedCategory}`} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
              {serviciosEnLista.map(({ principal: service, copias }, i) => {
                const tiers = opcionesDe(service.priceTiers, 'Precio Base', service.price);
                const desde = Math.min(...tiers.map(t => t.price));
                return (
                  <TarjetaCatalogo
                    key={service.id}
                    indice={i}
                    nombre={service.name}
                    onEditar={() => handleOpenEditService(service)}
                    foto={
                      <MiniaturaCatalogo
                        fotoId={service.fotoId}
                        encuadre={service.fotoId ? encuadres[service.fotoId] : null}
                        esVideo={!!service.fotoId && videos[service.fotoId] != null}
                        nombre={service.name}
                        icono={iconoCategoria('service', service.category)}
                        color={service.color || '#e11d48'}
                        className="w-16 h-16"
                      />
                    }
                    acciones={<>
                      {service.enVitrina !== false && (
                        <BotonEnlaceDirecto tipo="servicio" abrir={() => setEnlaceDe({ tipo: 'servicio', id: service.id, publicar: () => updateService(service.id, { enVitrina: true }) })} />
                      )}
                      <BotonDeTarjeta titulo="Editar servicio y precios" onClick={() => handleOpenEditService(service)}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </BotonDeTarjeta>
                      <BotonDeTarjeta titulo={variasSedes && sedeActual && !service.locationId ? `Quitar de ${sedeActual.name}` : 'Archivar servicio'} peligro onClick={() =>
                        archivar('servicio', service.id, service.name, !!(variasSedes && sedeActual && !service.locationId))
                      }>
                        <Archive className="w-3.5 h-3.5" />
                      </BotonDeTarjeta>
                    </>}
                    etiquetas={<EtiquetaSede locationId={service.locationId} />}
                    datos={<>
                      <span className="font-semibold text-slate-600 dark:text-neutral-300">{service.categoryName}</span>
                      <span aria-hidden>·</span>
                      <span className="inline-flex items-center gap-0.5"><Clock className="w-3 h-3" />{service.durationMinutes} min</span>
                      {service.aiPrecio && service.aiPrecio !== 'exacto' && (
                        <span className="inline-flex items-center gap-0.5 text-purple-600 dark:text-purple-300" title={service.aiPrecio === 'desde' ? 'La asistente dice «desde» el precio más bajo' : 'La asistente no dice el precio: lo confirma el salón'}>
                          <Bot className="w-3 h-3" /> {service.aiPrecio === 'desde' ? 'dice «desde»' : 'no dice el precio'}
                        </span>
                      )}
                    </>}
                    precio={
                      <PrecioDeTarjeta
                        desde={tiers.length > 1}
                        precio={enSuMoneda(desde, service.currencyCode)}
                        aproximado={esExtranjera(service.currencyCode) ? dinero(desde, service.currencyCode) : null}
                        nota={enTodasSedes
                          ? (copias.length ? `precio del salón · ${copias.length === 1 ? '1 sede con su precio' : `${copias.length} sedes con su precio`}` : 'igual en todas las sedes')
                          : tiers.length > 1 ? `${tiers.length} opciones` : null}
                      />
                    }
                    detalle={enTodasSedes
                      ? { titulo: 'Precio en cada sede', contenido: <ServicioEnSedes principal={service} copias={copias} sedes={sedesDelSalon} precio={(n, m) => enSuMoneda(n, m)} onEditar={handleOpenEditService} /> }
                      : tiers.length > 1
                        ? { titulo: `Ver las ${tiers.length} opciones`, contenido: (
                          <OpcionesDeTarjeta
                            opciones={tiers.map(t => ({
                              id: t.id, nombre: t.name, detalle: t.description,
                              marca: t.isDefault ? 'Base' : t.aiOfrece === false ? 'Solo salón' : null,
                              precio: enSuMoneda(t.price, service.currencyCode),
                            }))}
                          />
                        ) }
                        : null}
                    interruptores={<>
                      <InterruptorDeCatalogo
                        icono={<Bot className="w-3.5 h-3.5" />} titulo="Asistente" si="Lo ofrece" no="Pausado"
                        activo={!!service.aiAvailable} color={COLOR_ASISTENTE}
                        cambiar={(v) => toggleServiceAi(service.id, v)}
                      />
                      <SaleEnVitrina activo={service.enVitrina !== false} cambiar={(v) => updateService(service.id, { enVitrina: v })} />
                    </>}
                    pie={<CopiarASede desde={service.locationId} onCopiar={(sedes) => copiarServicio(service.id, sedes)} />}
                  />
                );
              })}
              </ListaAnimada>
            )}
          </div>
        )}

        {/* PRODUCTS LIST */}
        {activeTab === 'products' && (
          <div className="space-y-3">
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => setCargandoFactura(true)}
                className="w-full flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200/80 dark:border-neutral-800 text-left ios-touch cursor-pointer hover:border-[var(--primary)]"
              >
                <span className="p-2 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)]"><PackagePlus className="w-4 h-4" /></span>
                <span className="flex-1">
                  <span className="block text-[0.8125rem] font-bold text-slate-900 dark:text-white">Cargar factura del suplidor</span>
                  <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">Toma una foto o sube la imagen o el PDF: Lalan suma todos los productos de una vez</span>
                </span>
              </button>
            )}
            <AvisoSinFoto cuantos={productosSinFoto} que="producto" />
            {filteredProducts.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center p-6 bg-white dark:bg-neutral-900 rounded-2xl border border-dashed border-slate-300 dark:border-neutral-800">
                <Package className="w-10 h-10 text-slate-300 dark:text-neutral-700 mb-2" />
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No hay productos registrados
                </h4>
                <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1 max-w-xs">
                  Agrega productos de venta con sus precios minoristas y mayoristas.
                </p>
                <button
                  onClick={handleOpenAddProduct}
                  className="mt-4 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold ios-touch cursor-pointer"
                >
                  + Agregar Producto
                </button>
              </div>
            ) : (
              <ListaAnimada clave={`productos-${selectedCategory}`} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
              {filteredProducts.map((product, i) => {
                const tiers = opcionesDe(product.priceTiers, 'Precio PVP', product.basePrice);
                const desde = Math.min(...tiers.map(t => t.price));
                const bajo = product.minStock != null && product.stock <= product.minStock;
                // Un preparado cuesta lo que dice su receta (ya en la moneda del salón); lo demás, su costo de compra
                const costoTarjeta = product.preparedToOrder
                  ? (product.receta?.length ? product.costoPorcion ?? product.costoReceta ?? null : null)
                  : product.costPrice ?? null;
                const precioTarjeta = product.preparedToOrder ? (enBase(product.basePrice, product.currencyCode) ?? product.basePrice) : product.basePrice;
                const margen = costoTarjeta != null && precioTarjeta > 0 ? (precioTarjeta - costoTarjeta) / precioTarjeta : null;
                return (
                  <TarjetaCatalogo
                    key={product.id}
                    indice={i}
                    nombre={product.name}
                    onEditar={() => handleOpenEditProduct(product)}
                    foto={
                      <MiniaturaCatalogo
                        fotoId={product.fotoId}
                        encuadre={product.fotoId ? encuadres[product.fotoId] : null}
                        esVideo={!!product.fotoId && videos[product.fotoId] != null}
                        nombre={product.name}
                        icono={iconoCategoria('product', product.category)}
                        className="w-16 h-16"
                        pideFoto={!product.supplyOnly}
                      />
                    }
                    acciones={<>
                      {!product.preparedToOrder && (
                        <BotonDeTarjeta titulo="Recibir mercancía (con fecha de vencimiento)" onClick={() => setRecibiendo({ id: product.id, name: product.name, unit: product.unit, costPrice: (product as any).costPrice ?? null })}>
                          <PackagePlus className="w-3.5 h-3.5" />
                        </BotonDeTarjeta>
                      )}
                      {!product.supplyOnly && product.enVitrina !== false && (
                        <BotonEnlaceDirecto tipo="producto" abrir={() => setEnlaceDe({ tipo: 'producto', id: product.id, publicar: () => updateProduct(product.id, { enVitrina: true }) })} />
                      )}
                      <BotonDeTarjeta titulo="Editar producto y precios" onClick={() => handleOpenEditProduct(product)}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </BotonDeTarjeta>
                      <BotonDeTarjeta titulo="Archivar producto" peligro onClick={() => archivar('producto', product.id, product.name)}>
                        <Archive className="w-3.5 h-3.5" />
                      </BotonDeTarjeta>
                    </>}
                    etiquetas={<>
                      {conCompras && !product.preparedToOrder && (
                        <button type="button" onClick={() => setConProveedores({ id: product.id, name: product.name, unit: product.unit })}
                          title="A quién se lo compras" className={`inline-flex items-center gap-1 px-1.5 rounded-full text-[0.6875rem] font-semibold cursor-pointer ${proveedoresDe[product.id] ? 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300' : 'border border-dashed border-slate-300 dark:border-neutral-700 text-slate-400'}`}>
                          <Truck className="w-3 h-3" />
                          {proveedoresDe[product.id]
                            ? `${proveedoresDe[product.id].preferido}${proveedoresDe[product.id].cuantos > 1 ? ` +${proveedoresDe[product.id].cuantos - 1}` : ''}`
                            : 'Proveedor'}
                        </button>
                      )}
                      {variasSedes && sedeActual && product.precioPropio && (
                        <span className="inline-flex items-center gap-1 px-1.5 rounded-full bg-[var(--primary)]/10 text-[0.6875rem] font-semibold text-[var(--primary)]">
                          <MapPin className="w-3 h-3" /> precio de {sedeActual.name}
                        </span>
                      )}
                      {variasSedes && !sedeActual && (product.preciosPorSede?.length ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-300" title={product.preciosPorSede!.map(x => `${x.nombre}: ${enSuMoneda(x.basePrice, x.currencyCode)}`).join('\n')}>
                          <MapPin className="w-3 h-3" /> {product.preciosPorSede!.length === 1 ? `${product.preciosPorSede![0].nombre} tiene su precio` : `${product.preciosPorSede!.length} sedes con su precio`}
                        </span>
                      )}
                    </>}
                    datos={<>
                      <span className="font-semibold text-slate-600 dark:text-neutral-300">{product.categoryName}</span>
                      <span aria-hidden>·</span>
                      {product.preparedToOrder ? (
                        <span className="font-medium text-amber-600 dark:text-amber-400" title="Se prepara al momento: su inventario son sus insumos">
                          {product.porcionesPosibles != null && product.minStock != null && product.minStock > 0 && product.porcionesPosibles <= product.minStock && '⚠️ '}
                          🧑‍🍳 Preparado{product.porcionesPosibles != null ? ` · alcanza para ${product.porcionesPosibles}` : ' · sin receta'}
                        </span>
                      ) : (
                        <span className={`font-medium ${bajo ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {bajo && '⚠️ '}Quedan {product.stock} {!product.unit || product.unit === 'unit' ? 'unid.' : product.unit}
                          {product.unit === 'unit' && product.unitQty != null && (
                            <span className="text-slate-400 dark:text-neutral-500"> · {product.unitQty} {product.unitQtyUnit ?? 'ml'} c/u</span>
                          )}
                        </span>
                      )}
                      {product.supplyOnly && <span className="font-medium text-sky-600 dark:text-sky-400">🧺 Insumo</span>}
                      {variasSedes && !sedeActual && !product.preparedToOrder && (product.stockPorSede?.length ?? 0) > 0 && (
                        <span className="basis-full text-slate-400 dark:text-neutral-500">
                          {product.stockPorSede!.map(x => `${x.nombre} ${x.stock}`).join(' · ')}{(product.stockSinSede ?? 0) > 0 ? ` · sin sede ${product.stockSinSede}` : ''}
                        </span>
                      )}
                    </>}
                    precio={
                      <PrecioDeTarjeta
                        desde={tiers.length > 1}
                        precio={enSuMoneda(desde, product.currencyCode)}
                        aproximado={esExtranjera(product.currencyCode) ? dinero(desde, product.currencyCode) : null}
                        nota={tiers.length > 1 ? `${tiers.length} precios` : null}
                        extra={margen != null && (
                          <span className={`text-[0.625rem] font-extrabold px-1.5 py-0.5 rounded-full ${PASTILLA_DE_NIVEL[nivelDeGanancia(margen, !!product.preparedToOrder)]}`} title={product.preparedToOrder ? 'Lo que te queda de cada porción, con el costo de su receta' : 'Lo que le ganas sobre el costo'}>
                            {Math.round(margen * 100)}% margen
                          </span>
                        )}
                      />
                    }
                    detalle={tiers.length > 1 ? { titulo: `Ver los ${tiers.length} precios`, contenido: (
                      <OpcionesDeTarjeta
                        opciones={tiers.map(t => ({
                          id: t.id, nombre: t.name, detalle: t.description,
                          marca: t.isDefault ? 'PVP' : null,
                          precio: enSuMoneda(t.price, product.currencyCode),
                        }))}
                      />
                    ) } : null}
                    interruptores={<>
                      <InterruptorDeCatalogo
                        icono={<Bot className="w-3.5 h-3.5" />} titulo="Asistente" si="Lo ofrece" no="Pausado"
                        activo={!!product.aiAvailable} color={COLOR_ASISTENTE}
                        cambiar={(v) => toggleProductAi(product.id, v)}
                      />
                      {!product.supplyOnly && (
                        <SaleEnVitrina activo={product.enVitrina !== false} cambiar={(v) => updateProduct(product.id, { enVitrina: v })} />
                      )}
                    </>}
                  />
                );
              })}
              </ListaAnimada>
            )}
          </div>
        )}
      </PageContent>

      <HojaEnlaceDirecto pedido={enlaceDe} cerrar={() => setEnlaceDe(null)} />

      {/* SERVICE MODAL (Add / Edit + Dynamic Price Table) */}
      <IOSModal
        isOpen={showServiceModal}
        onClose={() => setShowServiceModal(false)}
        title={editingServiceId ? 'Editar Servicio' : 'Nuevo Servicio de Belleza'}
        subtitle="Configuración y Tabla de Precios Multinivel"
      >
        <form onSubmit={handleSaveService} className="space-y-0 text-xs">
          {/* Tab switcher — only show when editing */}
          {editingServiceId && (
            <div className="mb-4">
              <IOSSegmentedControl
                id="service-modal-tabs"
                options={[
                  { id: 'config', label: '⚙️ Configuración' },
                  { id: 'recipe', label: '🧪 Receta / Consumibles' },
                ]}
                value={serviceModalTab}
                onChange={(val) => setServiceModalTab(val as 'config' | 'recipe')}
              />
            </div>
          )}

          {/* ── RECIPE TAB ─────────────────────────────────────────────── */}
          {editingServiceId && serviceModalTab === 'recipe' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 text-[0.75rem] text-blue-700 dark:text-blue-300 leading-relaxed">
                Define qué productos usa este servicio y cuánto se gasta de cada uno. El sistema descuenta el stock automáticamente al completar una cita.
              </div>

              {ingredients.length === 0 ? (
                <div className="py-6 text-center text-[0.75rem] text-slate-400 dark:text-neutral-500 bg-slate-50 dark:bg-neutral-800/50 rounded-xl border border-dashed border-slate-200 dark:border-neutral-700">
                  <Package className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-neutral-600" />
                  <p>Sin ingredientes — agrega productos abajo</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {ingredients.map((ing, idx) => (
                    <div key={ing.productId} className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 shadow-xs">
                      <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[0.75rem] font-bold text-slate-900 dark:text-white truncate">
                          {ing.product?.name ?? ing.productId}
                        </p>
                        {ing.notes && (
                          <p className="text-[0.6875rem] text-slate-400 dark:text-neutral-500 truncate">{ing.notes}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <CampoNumero
                          conMiles={false}
                          aria-label="Cantidad"
                          valor={ing.quantity}
                          onCambio={n => setIngredients(prev => prev.map((i, j) => j === idx ? { ...i, quantity: n ?? 0 } : i))}
                          className="w-16 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.75rem] text-center font-bold focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                        <span className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-neutral-800 text-[0.6875rem] font-bold text-slate-600 dark:text-neutral-400 border border-slate-200 dark:border-neutral-700 min-w-[32px] text-center">
                          {ing.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIngredients(prev => prev.filter((_, j) => j !== idx))}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add new ingredient */}
              <div className="p-3.5 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 space-y-3">
                <p className="text-[0.6875rem] font-bold text-[var(--primary)] uppercase tracking-wide">+ Agregar producto consumible</p>
                <select
                  value={ingredientPickerProductId}
                  onChange={e => {
                    setIngredientPickerProductId(e.target.value);
                    const picked = products.find(p => p.id === e.target.value);
                    if (picked) {
                      const recipeUnit = (picked.unit === 'unit' && picked.unitQtyUnit) ? picked.unitQtyUnit : picked.unit ?? 'unit';
                      setIngredientUnit(recipeUnit);
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.75rem] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                >
                  <option value="">— Seleccionar producto —</option>
                  {products.filter(p => !p.preparedToOrder && !ingredients.find(i => i.productId === p.id)).map(p => {
                    const availLabel = (p.unit === 'unit' && p.unitQty != null)
                      ? `${p.stock} unid. × ${p.unitQty}${p.unitQtyUnit ?? 'ml'} = ${+(p.stock * p.unitQty).toFixed(2)}${p.unitQtyUnit ?? 'ml'} disponibles`
                      : `stock: ${p.stock} ${p.unit}`;
                    return <option key={p.id} value={p.id}>{p.name} · {availLabel}</option>;
                  })}
                </select>
                {(() => {
                  const picked = products.find(p => p.id === ingredientPickerProductId);
                  if (picked && picked.unit === 'unit' && picked.unitQty != null) {
                    const total = +(picked.stock * picked.unitQty).toFixed(2);
                    return (
                      <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 -mt-1.5 px-1">
                        Disponible: {picked.stock} unid. × {picked.unitQty} {picked.unitQtyUnit ?? 'ml'} = <strong className="text-slate-700 dark:text-neutral-300">{total} {picked.unitQtyUnit ?? 'ml'}</strong>
                      </p>
                    );
                  }
                  return null;
                })()}
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400 mb-1">Cantidad</label>
                    <CampoNumero
                      conMiles={false}
                      placeholder="Cantidad"
                      aria-label="Cantidad"
                      valor={ingredientQty}
                      onCambio={n => setIngredientQty(n == null ? '' : String(n))}
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.75rem] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    />
                  </div>
                  <div className="w-20 text-center">
                    <label className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400 mb-1">Unidad</label>
                    <div className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[0.75rem] text-slate-700 dark:text-neutral-300 font-bold">
                      {ingredientUnit}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400 mb-1">Nota opcional</label>
                  <input
                    type="text"
                    placeholder="ej: esmalte base, top coat"
                    value={ingredientNotes}
                    onChange={e => setIngredientNotes(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.75rem] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                  />
                </div>
                <button
                  type="button"
                  disabled={!ingredientPickerProductId}
                  onClick={() => {
                    if (!ingredientPickerProductId) return;
                    const prod = products.find(p => p.id === ingredientPickerProductId);
                    setIngredients(prev => [...prev, {
                      id: `local_${Date.now()}`,
                      productId: ingredientPickerProductId,
                      quantity: parseFloat(ingredientQty) || 1,
                      unit: ingredientUnit,
                      notes: ingredientNotes || undefined,
                      product: prod ? { id: prod.id, name: prod.name, category: prod.category, categoryName: prod.categoryName, sku: prod.sku, stock: prod.stock } : undefined,
                    }]);
                    setIngredientPickerProductId('');
                    setIngredientQty('1');
                    setIngredientNotes('');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-[0.75rem] font-bold disabled:opacity-40 ios-touch cursor-pointer transition"
                >
                  Agregar al servicio
                </button>
              </div>

              {editingServiceId && (
                <RiesgosDeReceta serviceId={editingServiceId} version={ingredients.map(i => i.id ?? i.productId).join(',')}
                  nombres={Object.fromEntries(ingredients.map(i => [i.productId, i.product?.name ?? '']))} />
              )}

              {/* Save button */}
              <button
                type="button"
                disabled={isSavingIngredients}
                onClick={async () => {
                  if (!editingServiceId) return;
                  setIsSavingIngredients(true);
                  try {
                    const saved = await saveIngredients(editingServiceId, ingredients.map(i => ({
                      productId: i.productId,
                      quantity: i.quantity,
                      unit: i.unit,
                      notes: i.notes,
                    })));
                    setIngredients(saved);
                    showToast('Receta guardada', 'Ingredientes actualizados', 'success');
                  } catch (e: any) {
                    showToast('Error al guardar', e?.message ?? 'Intenta de nuevo', 'warning');
                  } finally {
                    setIsSavingIngredients(false);
                  }
                }}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[var(--primary)] to-rose-500 text-white font-bold text-sm shadow-md ios-touch cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                {isSavingIngredients ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                    </svg>
                    Guardando receta…
                  </>
                ) : '✓ Guardar Receta'}
              </button>
            </div>
          )}

          {/* ── CONFIG TAB (default) ──────────────────────────────────── */}
          <div className={editingServiceId && serviceModalTab === 'recipe' ? 'hidden' : 'space-y-5'}>
          <SeccionesHoja className="space-y-5">

            {/* SECTION: Información del Servicio */}
            <SeccionHoja indice={0} icono={<Sparkles />} titulo="Información del servicio" corto="Información" detalle="Nombre, fotos, categoría y cuánto dura">

              <div>
                <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Kapping Gel con Nivelación Rusa"
                  value={serviceForm.name}
                  onChange={e => setServiceForm({ ...serviceForm, name: e.target.value })}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-semibold text-[0.875rem] placeholder:text-slate-300 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:bg-white dark:focus:bg-neutral-900 transition"
                />
              </div>

              <FotosDelCatalogo
                que="servicio"
                nombre={serviceForm.name}
                previa="w-28 sm:w-32 aspect-[4/5]"
                fotos={editingServiceId ? fotosGuardadas(servicioEnEdicion, videos) : fotosNuevoServicio}
                sede={sedeDeLaFotoDelServicio}
                onAgregar={async (foto) => {
                  if (!editingServiceId) { setFotosNuevoServicio(l => [...l, { clave: `nueva-${Date.now()}-${l.length}`, url: foto }]); return; }
                  // Dentro de una sede, un servicio de la cadena se separa en su copia: se sigue editando la copia
                  const listo = await galeriaServicio(editingServiceId, { agregar: foto });
                  if (listo.id !== editingServiceId) setEditingServiceId(listo.id);
                }}
                onAgregarVideo={async (archivo) => {
                  if (!editingServiceId) { setFotosNuevoServicio(l => [...l, videoPendiente(archivo, l.length)]); return; }
                  const listo = await galeriaServicio(editingServiceId, { video: archivo });
                  await cargarVideos();
                  if (listo.id !== editingServiceId) setEditingServiceId(listo.id);
                }}
                onQuitar={async (clave) => {
                  if (!editingServiceId) { setFotosNuevoServicio(l => l.filter(f => f.clave !== clave)); return; }
                  const listo = await galeriaServicio(editingServiceId, { quitar: clave });
                  if (listo.id !== editingServiceId) setEditingServiceId(listo.id);
                }}
                onOrdenar={async (claves) => {
                  if (!editingServiceId) { setFotosNuevoServicio(l => claves.map(c => l.find(f => f.clave === c)!).filter(Boolean)); return; }
                  const listo = await galeriaServicio(editingServiceId, { orden: claves });
                  if (listo.id !== editingServiceId) setEditingServiceId(listo.id);
                }}
                encuadres={encuadres}
                onEncuadre={guardarEncuadre}
              />

              <SelectorDeCategoria kind="service" value={serviceForm.category} onChange={(key, nombre) => setServiceForm({ ...serviceForm, category: key, categoryName: nombre })} />

              <QuienLoHace category={serviceForm.category} value={quienes} onChange={setQuienes} />

              <div>
                <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                  Duración estimada
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setServiceForm(prev => ({ ...prev, durationMinutes: Math.max(15, prev.durationMinutes - 5) }))}
                    className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-300 font-bold text-xl flex items-center justify-center hover:bg-slate-200 dark:hover:bg-neutral-700 transition ios-touch cursor-pointer shrink-0"
                  >−</button>
                  <div className="flex-1 text-center py-2.5 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700">
                    <span className="text-xl font-black text-slate-900 dark:text-white">{serviceForm.durationMinutes}</span>
                    <span className="text-[0.75rem] text-slate-500 dark:text-neutral-400 ml-1.5">minutos</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setServiceForm(prev => ({ ...prev, durationMinutes: prev.durationMinutes + 5 }))}
                    className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-300 font-bold text-xl flex items-center justify-center hover:bg-slate-200 dark:hover:bg-neutral-700 transition ios-touch cursor-pointer shrink-0"
                  >+</button>
                </div>
              </div>

              <div>
                <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                  Descripción <span className="normal-case font-normal opacity-60 text-[0.6875rem]">(el Bot IA la usa para explicar el servicio)</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Detalla qué incluye el servicio para que el Bot IA lo explique a las clientas..."
                  value={serviceForm.description}
                  onChange={e => setServiceForm({ ...serviceForm, description: e.target.value })}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:bg-white dark:focus:bg-neutral-900 transition resize-none leading-relaxed"
                />
              </div>

              <QueDiceLalan
                key={editingServiceId ?? 'nuevo'}
                sugiereSola={settings.lalanSugiereFichas !== false}
                tipo="servicio" nombre={serviceForm.name} categoria={serviceForm.categoryName} descripcion={serviceForm.description}
                value={serviceForm.lalanDice} onChange={t => setServiceForm(prev => ({ ...prev, lalanDice: t }))}
                onPonerEnVitrina={async (archivo) => {
                  // El mismo camino que «Fotos y videos»: sin guardar todavía, queda pendiente con las demás fotos
                  if (!editingServiceId) { setFotosNuevoServicio(l => [...l, videoPendiente(archivo, l.length)]); return; }
                  const listo = await galeriaServicio(editingServiceId, { video: archivo });
                  await cargarVideos();
                  if (listo.id !== editingServiceId) setEditingServiceId(listo.id);
                }}
              />
            </SeccionHoja>

            {/* SECTION: Tabla de Precios */}
            <SeccionHoja indice={1} icono={<Tag />} titulo="Precios" corto="Precios" detalle="Moneda y variantes: corto, largo, retoque…">
              <MonedaDelPrecio value={serviceForm.currencyCode} onChange={c => setServiceForm({ ...serviceForm, currencyCode: c })} ejemplo={serviceForm.priceTiers[0]?.price ?? serviceForm.price} />
              <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                Agrega variantes: corto o largo, retoque… Las que son solo para el salón (VIP, precio interno) márcalas así: la
                asistente no las ofrece, y una lista de precios puede usarlas para tus clientas VIP.
              </p>
              <div className="p-2.5 rounded-xl bg-purple-500/5 border border-purple-500/15 space-y-1.5">
                <div className="text-[0.6875rem] font-bold text-slate-700 dark:text-neutral-200 flex items-center gap-1.5"><Bot className="w-3.5 h-3.5 text-purple-500" /> Cuando la asistente habla del precio</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'exacto', t: 'Lo dice', d: 'El precio exacto' },
                    { id: 'desde', t: 'Desde', d: '«desde» el más bajo' },
                    { id: 'consultar', t: 'No lo dice', d: 'Lo confirma el salón' },
                  ] as { id: ModoPrecioAsistente; t: string; d: string }[]).map(o => (
                    <button key={o.id} type="button" onClick={() => setServiceForm(prev => ({ ...prev, aiPrecio: o.id }))}
                      className={`p-2 rounded-lg border text-left cursor-pointer ${serviceForm.aiPrecio === o.id
                        ? 'border-purple-500 bg-purple-500/10'
                        : 'border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900'}`}>
                      <div className="text-[0.6875rem] font-bold text-slate-900 dark:text-white">{o.t}</div>
                      <div className="text-[0.625rem] text-slate-500 dark:text-neutral-400 leading-tight">{o.d}</div>
                    </button>
                  ))}
                </div>
              </div>

              <VariantesDePrecio
                tiers={serviceForm.priceTiers}
                onTiers={t => setServiceForm(prev => ({ ...prev, priceTiers: t, price: t[0]?.price ?? prev.price }))}
                moneda={serviceForm.currencyCode || base}
                porSede={servicioPorSede ?? undefined}
                onPorSede={setServicioPorSede}
                sedeDeEstos={sedeDelServicio}
                permiteNo
                conAsistente
                conVitrina={tieneModulo('vitrina') && serviceForm.enVitrina && serviceForm.vitrinaPrecio === 'exacto'}
                nombreBase="Precio base"
              />
            </SeccionHoja>

            {/* SECTION: Ícono */}
            <SeccionHoja indice={2} icono={serviceForm.icon || '✨'} titulo="Ícono del servicio" corto="Ícono" detalle="Cómo se ve en la lista y en la Vitrina">
              <div className="grid grid-cols-10 gap-1">
                {['💅','💇‍♀️','💆‍♀️','🦶','✨','💎','🌸','🪷','🌺','🧖‍♀️','💄','👄','💋','🌹','🍃','🌿','🪻','🧴','🪨','🕯️','🛁','🧼','💫','⭐','🌟','🎀','🎁','🌙','☀️','🦋'].map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setServiceForm(prev => ({ ...prev, icon: emoji }))}
                    className={`h-9 w-full rounded-lg text-base flex items-center justify-center transition ios-touch cursor-pointer ${
                      serviceForm.icon === emoji
                        ? 'bg-[var(--primary)]/20 ring-2 ring-[var(--primary)]'
                        : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </SeccionHoja>

            {/* SECTION: Bot IA */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-purple-500/8 dark:bg-purple-500/10 border border-purple-500/20">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-[0.8125rem] text-slate-900 dark:text-white block">
                    Ofrecer con Bot IA
                  </span>
                  <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                    El bot lo ofrece en WhatsApp, IG y Messenger
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setServiceForm(prev => ({ ...prev, aiAvailable: !prev.aiAvailable }))}
                className={`relative w-12 h-6 rounded-full transition-colors duration-200 shrink-0 focus:outline-none ${
                  serviceForm.aiAvailable ? 'bg-purple-500' : 'bg-slate-300 dark:bg-neutral-700'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all duration-200 ${
                  serviceForm.aiAvailable ? 'left-6' : 'left-0.5'
                }`} />
              </button>
            </div>

            <VitrinaEnFormulario
              que="servicio"
              activo={serviceForm.enVitrina} onActivo={v => setServiceForm(prev => ({ ...prev, enVitrina: v }))}
              modo={serviceForm.vitrinaPrecio} onModo={m => setServiceForm(prev => ({ ...prev, vitrinaPrecio: m }))}
            />

            {serviceApiError && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-400 text-[0.75rem] font-medium">
                <span className="mt-0.5 shrink-0">⚠️</span>
                <span>{serviceApiError}</span>
              </div>
            )}

          </SeccionesHoja>
          </div>{/* end config tab */}

          <button
            type="submit"
            disabled={isSavingService}
            className={`w-full py-3.5 rounded-xl bg-gradient-to-r from-[var(--primary)] to-rose-500 text-white font-bold text-sm shadow-md ios-touch cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition mt-5 ${editingServiceId && serviceModalTab === 'recipe' ? 'hidden' : ''}`}
          >
            {isSavingService ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                </svg>
                {editingServiceId ? 'Guardando…' : 'Creando…'}
              </>
            ) : (
              editingServiceId ? '✓ Guardar Cambios del Servicio' : '✨ Crear Servicio en Catálogo'
            )}
          </button>
        </form>

      </IOSModal>

      {/* PRODUCT MODAL (Add / Edit + Dynamic Price Table) */}
      <IOSModal
        isOpen={showProductModal}
        onClose={() => setShowProductModal(false)}
        title={editingProductId ? 'Editar Producto' : 'Nuevo Producto en Boutique'}
        subtitle="Inventario y Precios de Venta"
      >
        <form onSubmit={handleSaveProduct} className="space-y-0 text-xs">
        <SeccionesHoja>

          {/* SECTION: Información básica */}
          <SeccionHoja indice={0} icono={<ShoppingBag />} titulo="Información del producto" corto="Información" detalle="Nombre, fotos, categoría y cómo se maneja">

            <div>
              <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                Nombre *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Olaplex Nº 4 Bond Maintenance Shampoo"
                value={productForm.name}
                onChange={e => setProductForm({ ...productForm, name: e.target.value })}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-semibold text-[0.875rem] placeholder:text-slate-300 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:bg-white dark:focus:bg-neutral-900 transition"
              />
            </div>

            {/* Un insumo no se vende: no sale en la Vitrina y no necesita foto */}
            {!productForm.supplyOnly && (
              <FotosDelCatalogo
                que="producto"
                nombre={productForm.name}
                previa="w-32 sm:w-36 aspect-square"
                fotos={editingProductId ? fotosGuardadas(products.find(p => p.id === editingProductId), videos) : fotosNuevoProducto}
                sede={variasSedes ? 'Todas las sedes' : null}
                onAgregar={async (foto) => {
                  if (!editingProductId) { setFotosNuevoProducto(l => [...l, { clave: `nueva-${Date.now()}-${l.length}`, url: foto }]); return; }
                  await galeriaProducto(editingProductId, { agregar: foto });
                }}
                onAgregarVideo={async (archivo) => {
                  if (!editingProductId) { setFotosNuevoProducto(l => [...l, videoPendiente(archivo, l.length)]); return; }
                  await galeriaProducto(editingProductId, { video: archivo });
                  await cargarVideos();
                }}
                onQuitar={async (clave) => {
                  if (!editingProductId) { setFotosNuevoProducto(l => l.filter(f => f.clave !== clave)); return; }
                  await galeriaProducto(editingProductId, { quitar: clave });
                }}
                onOrdenar={async (claves) => {
                  if (!editingProductId) { setFotosNuevoProducto(l => claves.map(c => l.find(f => f.clave === c)!).filter(Boolean)); return; }
                  await galeriaProducto(editingProductId, { orden: claves });
                }}
                encuadres={encuadres}
                onEncuadre={guardarEncuadre}
              />
            )}
            {/* Sin foto: si Plataforma tiene una de presentación de lo que es, se ofrece aquí mismo */}
            {!productForm.supplyOnly && editingProductId && !fotosGuardadas(products.find(p => p.id === editingProductId), videos).length && (
              <FotoSugerida key={editingProductId} productoId={editingProductId}
                onUsar={async (foto) => { await galeriaProducto(editingProductId, { agregar: foto }); }} />
            )}

            <SelectorDeCategoria kind="product" value={productForm.category} onChange={(key, nombre) => setProductForm({ ...productForm, category: key, categoryName: nombre })} />

            <div>
              <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                Cómo se maneja
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TIPOS_DE_PRODUCTO.map(t => {
                  const elegido = tipoDe(productForm) === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setProductForm({
                        ...productForm,
                        preparedToOrder: t.id === 'preparado',
                        supplyOnly: t.id === 'insumo',
                        // Un insumo no se ofrece a las clientas
                        aiAvailable: t.id === 'insumo' ? false : productForm.aiAvailable,
                      })}
                      className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border text-center transition ios-touch cursor-pointer ${
                        elegido
                          ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--primary)] font-bold'
                          : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-300'
                      }`}
                    >
                      <span className="text-base">{t.emoji}</span>
                      <span className="text-[0.6875rem] leading-tight">{t.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[0.6875rem] text-slate-400 dark:text-neutral-500 mt-1.5 px-1 leading-relaxed">
                {TIPOS_DE_PRODUCTO.find(t => t.id === tipoDe(productForm))?.ayuda}
              </p>
            </div>

            {!productForm.preparedToOrder && (
              <QueProductoEs key={editingProductId ?? 'nuevo'} productId={editingProductId} nombre={productForm.name} onPendiente={setVinculoNuevo} />
            )}

            <div>
              <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                Descripción <span className="normal-case font-normal opacity-60 text-[0.6875rem]">(el bot la usa para recomendar)</span>
              </label>
              <textarea
                rows={2}
                placeholder="Descripción que el bot utilizará para responder a clientas interesadas..."
                value={productForm.description}
                onChange={e => setProductForm({ ...productForm, description: e.target.value })}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:bg-white dark:focus:bg-neutral-900 transition resize-none leading-relaxed"
              />
            </div>

            {!productForm.supplyOnly && !productForm.preparedToOrder && (
              <QueDiceLalan
                key={editingProductId ?? 'nuevo'}
                sugiereSola={settings.lalanSugiereFichas !== false}
                tipo="producto" nombre={productForm.name} categoria={productForm.categoryName} descripcion={productForm.description}
                productoId={editingProductId}
                value={productForm.lalanDice} onChange={t => setProductForm(prev => ({ ...prev, lalanDice: t }))}
                onPonerEnVitrina={async (archivo) => {
                  if (!editingProductId) { setFotosNuevoProducto(l => [...l, videoPendiente(archivo, l.length)]); return; }
                  await galeriaProducto(editingProductId, { video: archivo });
                  await cargarVideos();
                }}
              />
            )}
          </SeccionHoja>

          {productForm.preparedToOrder ? (
            <SeccionHoja indice={1} icono={<Layers />} titulo="Receta (una porción)" corto="Receta" detalle="Lo que sale del inventario cada vez que se sirve">
              <RecetaDelPreparado
                productoId={editingProductId}
                receta={productForm.receta}
                onChange={receta => setProductForm({ ...productForm, receta })}
                otros={productForm.extraCostPerServing}
                onOtros={v => setProductForm(prev => ({ ...prev, extraCostPerServing: v }))}
                precio={productForm.basePrice}
                moneda={productForm.currencyCode || base}
                productos={products}
              />
            </SeccionHoja>
          ) : (
            <>
          {/* SECTION: Stock & Medidas */}
          <SeccionHoja indice={1} icono={<Package />} titulo="Existencias y medidas" corto="Existencias" detalle="Cuánto hay en cada sede y en qué se mide">

            <div>
              <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                {editingProductId ? 'Existencias' : 'Cantidad inicial'}
              </label>
              {editingProductId ? (() => {
                // Las existencias no se escriben aquí: entran con "Recibir mercancía" en una sede
                const p = products.find(x => x.id === editingProductId);
                const porSede = variasSedes && !sedeActual ? (p?.stockPorSede ?? []) : [];
                return (
                  <div className="space-y-2">
                    <div className="flex gap-2 items-center">
                      <div className="flex-1 px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-bold text-[0.875rem] tabular-nums">
                        {p?.stock ?? 0}{sedeActual ? <span className="font-normal text-slate-500"> en {sedeActual.name}</span> : variasSedes ? <span className="font-normal text-slate-500"> entre todas las sedes</span> : null}
                      </div>
                      <select
                        value={productForm.unit}
                        onChange={e => setProductForm({ ...productForm, unit: e.target.value })}
                        className="px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--primary)] text-xs"
                      >
                        <option value="unit">unidades</option>
                        <option value="ml">ml</option>
                        <option value="L">L</option>
                        <option value="g">g</option>
                        <option value="kg">kg</option>
                        <option value="oz">oz</option>
                        <option value="cl">cl</option>
                      </select>
                    </div>
                    {porSede.length > 0 && (
                      <ul className="text-[0.75rem] divide-y divide-slate-100 dark:divide-neutral-800">
                        {porSede.map(x => (
                          <li key={x.locationId} className="py-1 flex justify-between tabular-nums">
                            <span>{x.nombre}</span><span className="font-semibold">{x.stock} {productForm.unit === 'unit' ? 'unid.' : productForm.unit}</span>
                          </li>
                        ))}
                        {(p?.stockSinSede ?? 0) > 0 && (
                          <li className="py-1 flex justify-between tabular-nums text-amber-600 dark:text-amber-400">
                            <span>Sin sede asignada</span><span className="font-semibold">{p?.stockSinSede}</span>
                          </li>
                        )}
                      </ul>
                    )}
                    {p && !productForm.preparedToOrder && (
                      <button
                        type="button"
                        onClick={() => setRecibiendo({ id: p.id, name: p.name, unit: p.unit, costPrice: p.costPrice ?? null })}
                        className="flex items-center gap-1.5 text-[0.75rem] font-semibold text-[var(--primary)] cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5" /> Recibir mercancía
                      </button>
                    )}
                  </div>
                );
              })() : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <CampoNumero
                      conMiles={false}
                      placeholder="0"
                      aria-label="Cantidad inicial"
                      valor={productForm.stock}
                      onCambio={n => setProductForm(prev => ({ ...prev, stock: n ?? 0 }))}
                      className="flex-1 px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-bold text-[0.875rem] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:bg-white dark:focus:bg-neutral-900 transition"
                    />
                    <select
                      value={productForm.unit}
                      onChange={e => setProductForm({ ...productForm, unit: e.target.value })}
                      className="px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--primary)] text-xs"
                    >
                      <option value="unit">unidades</option>
                      <option value="ml">ml</option>
                      <option value="L">L</option>
                      <option value="g">g</option>
                      <option value="kg">kg</option>
                      <option value="oz">oz</option>
                      <option value="cl">cl</option>
                    </select>
                  </div>
                  {productForm.stock > 0 && (
                    <SedeDelStock value={sedeDelStockInicial.sede} onChange={sedeDelStockInicial.setSede} etiqueta="¿En qué sede está esta cantidad?" />
                  )}
                </div>
              )}
              <p className="text-[0.6875rem] text-slate-400 dark:text-neutral-500 mt-1.5 px-1">
                {editingProductId
                  ? 'Para sumar existencias usa "Recibir mercancía": entran en una sede.'
                  : 'Ej: 100 ml, 5 unidades, 200 g. Puedes dejarlo en 0 y recibir la mercancía después.'}
              </p>
            </div>

            {productForm.unit === 'unit' && (
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800/40 space-y-2.5">
                <p className="text-[0.75rem] font-bold text-sky-700 dark:text-sky-400">📦 ¿Cuánto contiene cada unidad?</p>
                <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 leading-relaxed">Si cada botella tiene 15 ml, escríbelo aquí para que el sistema calcule bien cuánto se usa en las recetas de tus servicios.</p>
                <div className="flex gap-2">
                  <CampoNumero
                    conMiles={false}
                    placeholder="ej: 15"
                    aria-label="Contenido"
                    valor={productForm.unitQty}
                    onCambio={n => setProductForm(prev => ({ ...prev, unitQty: n == null ? '' : String(n) }))}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400 transition"
                  />
                  <select
                    value={productForm.unitQtyUnit}
                    onChange={e => setProductForm({ ...productForm, unitQtyUnit: e.target.value })}
                    className="px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400 text-xs font-semibold transition"
                  >
                    <option value="ml">ml</option>
                    <option value="cl">cl</option>
                    <option value="L">L</option>
                    <option value="g">g</option>
                    <option value="kg">kg</option>
                    <option value="oz">oz</option>
                  </select>
                </div>
              </div>
            )}
          </SeccionHoja>
            </>
          )}

          {/* SECTION: Precios de Venta */}
          <SeccionHoja indice={2} icono={<Tag />} titulo="Precios de venta" corto="Precios" detalle="Lo que cobra cada sede">
            {variasSedes && (() => {
              // El precio es de la sede activa; en "Todas las sedes", el del salón
              const p = editingProductId ? products.find(x => x.id === editingProductId) : undefined;
              if (sedeActual) {
                return (
                  <div className="p-3 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/20 text-[0.75rem] text-slate-700 dark:text-neutral-200 space-y-1.5">
                    {p?.precioPropio ? (
                      <>
                        <p><b>{sedeActual.name}</b> tiene su propio precio. El salón cobra {enSuMoneda(p.precioSalon?.basePrice, p.precioSalon?.currencyCode)}.</p>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await usarPrecioDelSalon(p.id);
                            handleOpenEditProduct(r);
                            showToast('Precio del salón', `${sedeActual.name} vuelve a cobrar el precio del salón.`, 'success');
                          }}
                          className="font-semibold text-[var(--primary)] cursor-pointer"
                        >
                          Usar el precio del salón
                        </button>
                      </>
                    ) : (
                      <p>{editingProductId ? 'Cobra el precio del salón.' : 'Este será el precio del salón.'} {editingProductId && <>Si lo cambias aquí, el nuevo precio queda solo para <b>{sedeActual.name}</b>.</>}</p>
                    )}
                  </div>
                );
              }
              return (
                <p className="text-[0.75rem] text-slate-500 dark:text-neutral-400">
                  El precio de arriba es el del salón. Abajo de cada tarifa eliges si cada sede cobra lo mismo u otro precio.
                </p>
              );
            })()}
            <MonedaDelPrecio value={productForm.currencyCode} onChange={c => setProductForm({ ...productForm, currencyCode: c })} ejemplo={productForm.priceTiers[0]?.price ?? productForm.basePrice} />

            <VariantesDePrecio
              tiers={productForm.priceTiers}
              onTiers={t => setProductForm(prev => ({ ...prev, priceTiers: t, basePrice: t[0]?.price ?? prev.basePrice }))}
              moneda={productForm.currencyCode || base}
              porSede={productoPorSede ?? undefined}
              onPorSede={setProductoPorSede}
              sedeDeEstos={sedeActual}
              conVitrina={tieneModulo('vitrina') && !productForm.supplyOnly && productForm.enVitrina && productForm.vitrinaPrecio === 'exacto'}
              nombreBase="Precio al público"
              ejemploNombre="Ej: Mayorista, después de la cita"
            />
          </SeccionHoja>

          {/* SECTION: Costo & Rentabilidad */}
          <SeccionHoja indice={3} icono={<DollarSign />} titulo="Costo y ganancia" corto="Ganancia" detalle="Lo que te cuesta y cuánto te queda">
            {productForm.preparedToOrder ? (() => {
              const c = costoDePorcion(productForm.receta, products, enBase, Number(productForm.extraCostPerServing) || 0);
              const tier = productForm.priceTiers.find(t => t.isDefault) ?? productForm.priceTiers[0];
              const precioSalon = tier?.price ?? productForm.basePrice;
              // Con varias sedes, lo que cobra cada una (puede ser propio); con una, el precio sin más
              const precios = variasSedes && !sedeActual && productoPorSede && tier
                ? sedesDelSalon.map(sd => {
                    const x = productoPorSede[sd.id]?.[tier.id];
                    return { id: sd.id, nombre: sd.name, precio: x?.modo === 'propio' ? x.precio : precioSalon };
                  })
                : [{ id: 'salon', nombre: variasSedes && sedeActual ? sedeActual.name : null, precio: precioSalon }];
              return (
                <GananciaDelPreparado
                  costo={c.total} insumos={c.insumos} otros={c.otros} faltanCostos={c.faltanCostos}
                  sinReceta={productForm.receta.length === 0}
                  moneda={productForm.currencyCode || base}
                  precios={precios}
                  minStock={productForm.minStock}
                  onMinStock={v => setProductForm(prev => ({ ...prev, minStock: v }))}
                />
              );
            })() : (
            <>
            <p className="text-[0.6875rem] text-slate-500 dark:text-neutral-400 leading-relaxed">
              ¿Cuánto te costó comprar este producto? Con ese dato calculamos automáticamente tu ganancia real por servicio y por venta.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                  Costo de compra
                </label>
                <div className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-amber-200 dark:border-amber-800/50 focus-within:ring-2 focus-within:ring-amber-400 transition">
                  <DollarSign className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <CampoNumero
                    placeholder="0.00"
                    aria-label="Costo de compra"
                    valor={productForm.costPrice}
                    onCambio={n => setProductForm(prev => ({ ...prev, costPrice: n == null ? '' : String(n) }))}
                    className="flex-1 bg-transparent text-[0.875rem] font-bold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                {productForm.costPrice !== '' && productForm.basePrice > 0 && Number(productForm.costPrice) > 0 && (() => {
                  const margin = Math.round(((productForm.basePrice - Number(productForm.costPrice)) / productForm.basePrice) * 100);
                  const isGood = margin >= 35;
                  const isOk = margin >= 15;
                  return (
                    <p className={`text-[0.6875rem] mt-1.5 px-0.5 font-bold ${isGood ? 'text-emerald-600 dark:text-emerald-400' : isOk ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {isGood ? '✓' : isOk ? '⚠' : '↓'} Ganancia: {margin}% {isGood ? '(Excelente)' : isOk ? '(Ajustado)' : '(Bajo)'}
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                  Stock mínimo (alerta)
                </label>
                <CampoNumero
                  conMiles={false}
                  placeholder="ej: 5"
                  aria-label="Stock mínimo"
                  valor={productForm.minStock}
                  onCambio={n => setProductForm(prev => ({ ...prev, minStock: n == null ? '' : String(n) }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-[0.875rem] font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400 transition"
                />
                <p className="text-[0.6875rem] text-slate-400 dark:text-neutral-500 mt-1.5 px-0.5 leading-relaxed">
                  Te avisamos cuando quede menos de este número
                </p>
              </div>
            </div>

            {/* Lot tracking toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-neutral-800/50 border border-slate-200 dark:border-neutral-700">
              <div className="pr-4">
                <span className="text-[0.8125rem] font-bold text-slate-800 dark:text-white block">
                  Control por Lotes
                </span>
                <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                  Registra fechas de vencimiento para desechar primero lo que vence antes
                </span>
              </div>
              <button
                type="button"
                onClick={() => setProductForm(prev => ({ ...prev, hasLotTracking: !prev.hasLotTracking }))}
                className={`relative w-12 h-6 rounded-full transition-colors duration-200 shrink-0 focus:outline-none ${
                  productForm.hasLotTracking ? 'bg-amber-500' : 'bg-slate-300 dark:bg-neutral-700'
                }`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all duration-200 ${
                  productForm.hasLotTracking ? 'left-6' : 'left-0.5'
                }`} />
              </button>
            </div>

            {productForm.hasLotTracking && (
              <div>
                <label className="block text-[0.6875rem] font-semibold text-slate-400 dark:text-slate-500 mb-1.5 uppercase tracking-wide">
                  Orden de salida de lotes
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setProductForm(prev => ({ ...prev, lotStrategy: 'FEFO' }))}
                    className={`p-3 rounded-xl border text-left transition ios-touch cursor-pointer ${
                      productForm.lotStrategy === 'FEFO'
                        ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700'
                        : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600'
                    }`}
                  >
                    <span className={`block text-[0.75rem] font-bold mb-0.5 ${productForm.lotStrategy === 'FEFO' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-800 dark:text-white'}`}>Primero el que vence antes</span>
                    <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">Recomendado para cosméticos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductForm(prev => ({ ...prev, lotStrategy: 'FIFO' }))}
                    className={`p-3 rounded-xl border text-left transition ios-touch cursor-pointer ${
                      productForm.lotStrategy === 'FIFO'
                        ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700'
                        : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-700 hover:border-slate-300 dark:hover:border-neutral-600'
                    }`}
                  >
                    <span className={`block text-[0.75rem] font-bold mb-0.5 ${productForm.lotStrategy === 'FIFO' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-800 dark:text-white'}`}>Primero el que entró antes</span>
                    <span className="block text-[0.6875rem] text-slate-500 dark:text-neutral-400">Por orden de compra</span>
                  </button>
                </div>
              </div>
            )}
            </>
            )}
          </SeccionHoja>

          {/* SECTION: Bot IA */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-purple-500/8 dark:bg-purple-500/10 border border-purple-500/20 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-[0.8125rem] text-slate-900 dark:text-white block">
                  Recomendar con Bot IA
                </span>
                <span className="text-[0.6875rem] text-slate-500 dark:text-neutral-400">
                  {productForm.preparedToOrder
                    ? 'Lalan lo ofrece cuando preguntan qué hay para tomar o picar'
                    : 'Lalan lo sugiere cuando preguntan por cuidados o productos'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setProductForm(prev => ({ ...prev, aiAvailable: !prev.aiAvailable }))}
              className={`relative w-12 h-6 rounded-full transition-colors duration-200 shrink-0 focus:outline-none ${
                productForm.aiAvailable ? 'bg-purple-500' : 'bg-slate-300 dark:bg-neutral-700'
              }`}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all duration-200 ${
                productForm.aiAvailable ? 'left-6' : 'left-0.5'
              }`} />
            </button>
          </div>

          {/* Un insumo no se vende: no sale en la Vitrina */}
          {!productForm.supplyOnly && (
            <div className="mb-5">
              <VitrinaEnFormulario
                que="producto"
                activo={productForm.enVitrina} onActivo={v => setProductForm(prev => ({ ...prev, enVitrina: v }))}
                modo={productForm.vitrinaPrecio} onModo={m => setProductForm(prev => ({ ...prev, vitrinaPrecio: m }))}
              />
            </div>
          )}

          {productApiError && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-400 text-[0.75rem] font-medium mb-4">
              <span className="mt-0.5 shrink-0">⚠️</span>
              <span>{productApiError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSavingProduct}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[var(--primary)] to-rose-500 text-white font-bold text-sm shadow-md ios-touch cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition"
          >
            {isSavingProduct ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                </svg>
                {editingProductId ? 'Guardando…' : 'Creando…'}
              </>
            ) : (
              editingProductId ? '✓ Guardar Cambios del Producto' : '🛍️ Guardar Producto en Catálogo'
            )}
          </button>
        </SeccionesHoja>
        </form>
     
      </IOSModal>
      <RecibirMercancia producto={recibiendo} onClose={() => setRecibiendo(null)} />
      <ProveedoresDelProducto producto={conProveedores} onClose={() => setConProveedores(null)} onCambio={cargarProveedores} />
      <QuitarLosQueNoHaces abierto={limpiando} onCerrar={() => setLimpiando(false)} />
      <CatalogoALalan
        isOpen={catalogoALalan}
        onClose={() => setCatalogoALalan(false)}
        onAbrirProducto={id => {
          const p = products.find(x => x.id === id);
          if (!p) return;
          setCatalogoALalan(false);
          setActiveTab('products');
          handleOpenEditProduct(p);
        }}
      />
      <RecibirFactura
        isOpen={cargandoFactura}
        onClose={() => setCargandoFactura(false)}
        productos={products.filter(p => !p.preparedToOrder).map(p => ({ id: p.id, name: p.name, unit: p.unit }))}
      />
      {modalConfirmar}
    </div>
  );
};
