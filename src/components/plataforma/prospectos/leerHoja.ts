/**
 * Lee la hoja de prospectos de Luis (prospectos-salones.xlsx) en el navegador:
 * la pestaña «Prospectos» (o la primera), una fila = columna → valor. Las
 * columnas las entiende el servidor (Estado, Salón, Teléfono, Instagram…).
 */
export async function leerHojaProspectos(archivo: File): Promise<{ columnas: string[]; filas: (string | number | boolean | null)[][] }> {
  const XLSX = await import('xlsx');
  const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true });
  const nombre = libro.SheetNames.find((n) => /prospect/i.test(n)) ?? libro.SheetNames[0];
  if (!nombre) return { columnas: [], filas: [] };
  const tabla = XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[nombre], { header: 1, defval: null, raw: true });
  const [titulos = [], ...resto] = tabla;
  const columnas = titulos.map((t) => String(t ?? '').trim().slice(0, 120));
  // Fechas como AAAA-MM-DD (así viajan bien) y nada de filas vacías
  const filas = resto
    .map((f) => columnas.map((_, i) => {
      const v = f[i];
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : null;
    }))
    .filter((f) => f.some((v) => v !== null && String(v).trim() !== ''));
  return { columnas, filas };
}
