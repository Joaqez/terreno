/**
 * Certificado de reconocimiento al completar un ciclo del objetivo de la
 * tienda (E4, D9 — 2026-12-07). Solo web (la app se usa como PWA).
 *
 * Se dibuja en un canvas y se guarda como un PDF de una página con esa
 * imagen (JPEG) adentro. El PDF se arma a mano para no sumar una librería:
 * funciona sin señal y también en iPhone con la app en pantalla de inicio,
 * donde `window.print()` no hace nada.
 */

export interface DatosCertificado {
  reconocimiento: string; // ej. "Tienda al día"
  tienda: string;
  ciclo: number;
  reportesRequeridos: number;
  completadoEn: string; // ISO
}

// A4 apaisado: 842 x 595 puntos. El canvas va a ~200 ppp.
const PDF_ANCHO = 842;
const PDF_ALTO = 595;
const ESCALA = 2.78;
const VERDE = '#24625B';
const TINTA = '#17231F';
const SUAVE = '#5B6B66';

/** Nombre de archivo sin tildes ni caracteres raros. */
export function nombreArchivoCertificado(d: DatosCertificado): string {
  const limpio = d.tienda
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `Certificado-${limpio || 'tienda'}-ciclo-${d.ciclo}.pdf`;
}

export function fechaLarga(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Santiago',
  });
}


/** Achica la letra hasta que el texto quepa en el ancho dado. */
function textoAjustado(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, maxAncho: number, peso: string, tamano: number) {
  let t = tamano;
  do {
    ctx.font = `${peso} ${t}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    if (ctx.measureText(texto).width <= maxAncho) break;
    t -= 2;
  } while (t > 12);
  ctx.fillText(texto, x, y);
}

async function dibujar(d: DatosCertificado): Promise<HTMLCanvasElement> {
  const w = Math.round(PDF_ANCHO * ESCALA);
  const h = Math.round(PDF_ALTO * ESCALA);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const u = ESCALA; // 1 punto del PDF

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  // Doble marco
  ctx.strokeStyle = VERDE;
  ctx.lineWidth = 6 * u;
  ctx.strokeRect(22 * u, 22 * u, w - 44 * u, h - 44 * u);
  ctx.lineWidth = 1.2 * u;
  ctx.strokeRect(34 * u, 34 * u, w - 68 * u, h - 68 * u);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const cx = w / 2;
  const ancho = w - 160 * u;


  ctx.fillStyle = SUAVE;
  textoAjustado(ctx, 'CERTIFICADO DE RECONOCIMIENTO', cx, 120 * u, ancho, '600', 15 * u);

  ctx.fillStyle = VERDE;
  textoAjustado(ctx, d.reconocimiento, cx, 190 * u, ancho, '700', 44 * u);

  ctx.fillStyle = SUAVE;
  textoAjustado(ctx, 'Se otorga a', cx, 250 * u, ancho, '400', 15 * u);

  ctx.fillStyle = TINTA;
  textoAjustado(ctx, d.tienda, cx, 295 * u, ancho, '700', 30 * u);

  // Línea bajo el nombre
  ctx.strokeStyle = '#C9D6D2';
  ctx.lineWidth = 1 * u;
  ctx.beginPath();
  ctx.moveTo(cx - 200 * u, 315 * u);
  ctx.lineTo(cx + 200 * u, 315 * u);
  ctx.stroke();

  ctx.fillStyle = TINTA;
  textoAjustado(
    ctx,
    `por completar el ciclo ${d.ciclo} del objetivo de la tienda:`,
    cx,
    360 * u,
    ancho,
    '400',
    16 * u
  );
  textoAjustado(ctx, `${d.reportesRequeridos} reportes de tienda aprobados por Brand On.`, cx, 385 * u, ancho, '400', 16 * u);

  ctx.fillStyle = SUAVE;
  textoAjustado(ctx, `Completado el ${fechaLarga(d.completadoEn)}`, cx, 440 * u, ancho, '600', 14 * u);

  ctx.fillStyle = VERDE;
  textoAjustado(ctx, 'Brand On', cx, 510 * u, ancho, '700', 18 * u);

  return canvas;
}

/** PDF mínimo de una página con una imagen JPEG que la cubre entera. */
function pdfConJpeg(jpeg: Uint8Array, anchoPx: number, altoPx: number): Blob {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const offsets: number[] = [];
  let largo = 0;
  const agregar = (p: Uint8Array | string) => {
    const b = typeof p === 'string' ? enc.encode(p) : p;
    partes.push(b);
    largo += b.length;
  };
  const objeto = (n: number, cuerpo: string) => {
    offsets[n] = largo;
    agregar(`${n} 0 obj\n${cuerpo}\nendobj\n`);
  };

  agregar('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objeto(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_ANCHO} ${PDF_ALTO}] ` +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'
  );
  offsets[4] = largo;
  agregar(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${anchoPx} /Height ${altoPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  agregar(jpeg);
  agregar('\nendstream\nendobj\n');
  const contenido = `q ${PDF_ANCHO} 0 0 ${PDF_ALTO} 0 0 cm /Im0 Do Q`;
  objeto(5, `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`);

  const inicioXref = largo;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  agregar(xref);
  agregar(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);

  return new Blob(partes as BlobPart[], { type: 'application/pdf' });
}

export async function generarCertificado(d: DatosCertificado): Promise<Blob> {
  const canvas = await dibujar(d);
  const jpegBlob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/jpeg', 0.92)
  );
  const jpeg = new Uint8Array(await jpegBlob.arrayBuffer());
  return pdfConJpeg(jpeg, canvas.width, canvas.height);
}

/** Genera el certificado y lo descarga (en iPhone se abre para compartir o guardar). */
export async function descargarCertificado(d: DatosCertificado): Promise<void> {
  const blob = await generarCertificado(d);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivoCertificado(d);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
