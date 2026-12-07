import AsyncStorage from '@react-native-async-storage/async-storage';
import { InventarioTienda, ItemChecklist, LineaStock, PreguntaMantencion, Producto, RevisionReporte } from '../types';
import { agruparPorLinea } from './catalogo';

/** Nombre corto por producto ("V80 · Blueberry Ice") a partir de su línea y sabor. */
export function nombresCortos(productos: Producto[]): Record<string, string> {
  const nombres: Record<string, string> = {};
  for (const linea of agruparPorLinea(productos)) {
    const modelo = linea.titulo.split(' · ')[0].replace(/^IGNITE\s+/i, '');
    for (const { producto, sabor } of linea.items) nombres[producto.id] = `${modelo} ${sabor}`;
  }
  return nombres;
}

/**
 * Reporte de tienda (E2, 2026-12-07): cálculos y borrador local.
 * Ver ReporteTienda en src/types y docs/plan-perfil-externo.md.
 */

/** Pregunta del checklist que va en las visitas de vendedores (como siempre, salvo que se apague). */
export const enVisitas = (p: PreguntaMantencion) => p.activa && p.paraVendedores !== false;
/** Pregunta del checklist que va en el reporte de las personas de tienda. */
export const enReporteTienda = (p: PreguntaMantencion) => p.activa && p.paraTiendas === true;

export type EstadoLinea = 'sin_informar' | 'quiebre' | 'reponer' | 'bajo' | 'ok';

/** Total contado; null si falta informar algo que se debía informar. */
export function totalLinea(l: LineaStock, bodegaRevisada: boolean): number | null {
  if (l.exhibicion == null) return null;
  if (!bodegaRevisada) return l.exhibicion;
  if (l.bodega == null) return null;
  return l.exhibicion + l.bodega;
}

/**
 * quiebre = no hay en ninguna parte; reponer = no hay en exhibición pero sí
 * en bodega; bajo = bajo el mínimo del producto (si tiene uno fijado).
 */
export function estadoLinea(l: LineaStock, bodegaRevisada: boolean, producto?: Producto): EstadoLinea {
  const total = totalLinea(l, bodegaRevisada);
  if (total == null) return 'sin_informar';
  if (total === 0) return 'quiebre';
  if (l.exhibicion === 0 && (l.bodega ?? 0) > 0) return 'reponer';
  if (producto?.stockMinimo != null && total < producto.stockMinimo) return 'bajo';
  return 'ok';
}

export const TEXTO_ESTADO: Record<EstadoLinea, string> = {
  sin_informar: 'Falta informar',
  quiebre: 'Quiebre',
  reponer: 'Reponer de bodega',
  bajo: 'Inventario bajo',
  ok: '',
};

/**
 * Unidades → presencia (E3): un reporte aprobado actualiza lo precargado en
 * "Productos en tienda" de los vendedores. Más de 0 = presente.
 */
export function presenciaDeStock(stock: LineaStock[], bodegaRevisada: boolean): InventarioTienda {
  const item = (l: LineaStock) => ({ productoId: l.productoId, nombre: l.nombre, sku: l.sku });
  return {
    exhibidor: stock.filter((l) => (l.exhibicion ?? 0) > 0).map(item),
    bodega: bodegaRevisada ? stock.filter((l) => (l.bodega ?? 0) > 0).map(item) : [],
    bodegaRevisada,
  };
}

/** Semana ISO ("2026-W50") de una fecha YYYY-MM-DD (lunes a domingo). */
export function semanaISO(fechaYMD: string): string {
  const [y, m, d] = fechaYMD.split('-').map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  const dia = fecha.getUTCDay() || 7; // lunes = 1 ... domingo = 7
  fecha.setUTCDate(fecha.getUTCDate() + 4 - dia); // jueves de esa semana
  const inicioAnio = new Date(Date.UTC(fecha.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((fecha.getTime() - inicioAnio.getTime()) / 86400000 + 1) / 7);
  return `${fecha.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

/** SHA-256 (hex) del archivo: misma foto = misma huella. Vacío si el navegador no lo soporta. */
export async function huellaArchivo(uri: string): Promise<string> {
  try {
    const datos = await (await fetch(uri)).arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

// ---- Borrador local ----
// Vive en el celular (no en Firestore) hasta que se envía: si se corta la
// señal o se cierra la app a mitad, se retoma donde quedó.

export interface BorradorReporte {
  id: string;
  tiendaId: string;
  creadoEn: string;
  stock: LineaStock[];
  bodegaRevisada: boolean;
  exhibicion: ItemChecklist[];
  fotos: { url: string; huella: string; tomadaEn: string; repetida?: boolean }[];
  observaciones: string;
  /** Si es la corrección de un reporte ya enviado (E3): se reenvía con el
   * mismo id y versión + 1, conservando las revisiones anteriores. */
  corrigiendo?: { version: number; semana: string; revision?: RevisionReporte; historial?: RevisionReporte[] };
}

const claveBorrador = (uid: string) => `terreno:borrador-reporte:${uid}`;

export async function guardarBorradorReporte(uid: string, borrador: BorradorReporte | null) {
  try {
    if (borrador) await AsyncStorage.setItem(claveBorrador(uid), JSON.stringify(borrador));
    else await AsyncStorage.removeItem(claveBorrador(uid));
  } catch (err) {
    console.error('No se pudo guardar el borrador del reporte', err);
  }
}

export async function leerBorradorReporte(uid: string): Promise<BorradorReporte | null> {
  try {
    const crudo = await AsyncStorage.getItem(claveBorrador(uid));
    return crudo ? (JSON.parse(crudo) as BorradorReporte) : null;
  } catch {
    return null;
  }
}
