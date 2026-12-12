/** Pagos de cada salón y lo que cuesta (Plataforma). Montos en centavos */

export type MedioPago = 'transferencia' | 'tarjeta' | 'efectivo' | 'otro';
export const MEDIOS_PAGO: { id: MedioPago; nombre: string }[] = [
  { id: 'transferencia', nombre: 'Transferencia' },
  { id: 'tarjeta', nombre: 'Tarjeta' },
  { id: 'efectivo', nombre: 'Efectivo' },
  { id: 'otro', nombre: 'Otro' },
];
export const nombreMedio = (m: string) => MEDIOS_PAGO.find((x) => x.id === m)?.nombre ?? m;

export interface PagoSalon {
  id: string; montoCent: number; moneda: string; tasaUsd: number; tasaFuente: string; medio: MedioPago;
  referencia: string | null; comisionMedioCent: number; cobradoEn: string; cubreDesde: string; cubreHasta: string;
  notas: string | null; estado: 'valido' | 'anulado'; anuladoMotivo: string | null; anuladoEn: string | null;
  registradoNombre: string | null; creadoEn: string;
}

export interface PagosDeSalon {
  pagadoHasta: string | null;
  plan: { nombre: string; precio: number; moneda: string } | null;
  tasaDolar: number;
  pagos: PagoSalon[];
}

export interface CostoSalon {
  tenantId: string; nombre: string; activo: boolean; equipo: string | null; embajador: string | null; pagos: number;
  cobrado: { moneda: string; cent: number }[];
  cobradoUsdCent: number; iaUsdCent: number; vozUsdCent: number; llamadasUsdCent: number; medioUsdCent: number;
  compartidoUsdCent: number; costoUsdCent: number; quedaUsdCent: number;
}

export interface CostosDelMes {
  mes: string; tasaDolar: number; llamadaMinutoUsd: number; facturasUsdCent: number; salonesQuePagaron: number;
  totales: Pick<CostoSalon, 'cobradoUsdCent' | 'costoUsdCent' | 'quedaUsdCent' | 'iaUsdCent' | 'vozUsdCent' | 'llamadasUsdCent' | 'medioUsdCent' | 'compartidoUsdCent'>;
  salones: CostoSalon[];
  mesActual: string;
}

export interface FacturaPlataforma {
  id: string; mes: string; proveedor: string; concepto: string | null; montoCent: number; moneda: string; tasaUsd: number; notas: string | null; anulada: boolean;
}

/** 299050, DOP → «RD$ 2,990.50» */
export const dinero = (cent: number, moneda: string) => {
  const n = (cent / 100).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return moneda === 'DOP' ? `RD$ ${n}` : moneda === 'USD' ? `US$ ${n}` : `${moneda} ${n}`;
};

/** Centavos de dólar a pesos, con la tasa del día: el informe se lee en pesos */
export const enPesos = (usdCent: number, tasa: number) => dinero(Math.round(usdCent * tasa), 'DOP');

/** "2026-12" → «diciembre 2026» */
export const nombreMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** "2026-12" ± n meses */
export const moverMes = (mes: string, n: number) => {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
