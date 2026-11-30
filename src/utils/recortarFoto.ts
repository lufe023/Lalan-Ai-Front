/**
 * El pedazo de una página del catálogo donde está la foto de un servicio o
 * producto (lo marca Lalan al leerlo, en % de la página). Sale en JPEG de a
 * lo sumo 1200 px por lado, listo para ser la portada.
 */
export interface RecuadroEnFoto { x: number; y: number; ancho: number; alto: number }

const LADO_MAXIMO = 1200;

export async function recortarFoto(f: Blob, r: RecuadroEnFoto): Promise<string | null> {
  try {
    const img = await createImageBitmap(f);
    const sx = Math.round((r.x / 100) * img.width);
    const sy = Math.round((r.y / 100) * img.height);
    const sw = Math.round((r.ancho / 100) * img.width);
    const sh = Math.round((r.alto / 100) * img.height);
    if (sw < 24 || sh < 24) return null;
    const escala = Math.min(1, LADO_MAXIMO / Math.max(sw, sh));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(sw * escala);
    lienzo.height = Math.round(sh * escala);
    lienzo.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', 0.85);
  } catch {
    return null;
  }
}

/** Una página que llegó como foto en data URL (de Canva) vuelta archivo, para leerla como las demás */
export async function archivoDeDataUrl(url: string, nombre: string): Promise<File> {
  const blob = await (await fetch(url)).blob();
  return new File([blob], nombre, { type: blob.type || 'image/jpeg' });
}
