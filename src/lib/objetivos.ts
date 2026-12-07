import { ReporteTienda } from '../types';

/**
 * Objetivos de las tiendas (E4, 2026-12-07). Configuración en
 * `objetivos/actual` (la edita un supervisor; sin documento valen los
 * valores por defecto). El objetivo es POR TIENDA (decisión 2026-12-07): los
 * reportes aprobados de cualquier persona de la tienda suman al mismo.
 *
 * El avance NO se guarda: se calcula siempre desde los reportes aprobados,
 * así no puede contar dos veces (reintentos, envíos simultáneos) y da lo
 * mismo en el celular de la tienda y en el panel. Lo que sí está protegido en
 * el servidor es que solo un supervisor aprueba (firestore.rules).
 */
export interface ConfigObjetivo {
  /** Reportes aprobados para completar un ciclo. */
  reportesRequeridos: number;
  /** Máximo de reportes que cuentan por semana (lunes a domingo, hora de Chile). */
  maxPorSemana: number;
  /** Días mínimos entre dos reportes que cuentan (0 = sin mínimo). */
  separacionMinimaDias: number;
  /** Desde qué fecha (YYYY-MM-DD) cuentan los reportes. Vacío = todos. */
  desde: string;
  /** Texto del reconocimiento al completar un ciclo (no material). */
  reconocimiento: string;
}

export const OBJETIVO_POR_DEFECTO: ConfigObjetivo = {
  reportesRequeridos: 8,
  maxPorSemana: 2,
  separacionMinimaDias: 0,
  desde: '',
  reconocimiento: 'Tienda al día',
};

export interface AvanceObjetivo {
  /** Ciclos ya completados (cada uno con la fecha del reporte que lo cerró). */
  ciclos: { numero: number; completadoEn: string }[];
  /** Reportes que cuentan en el ciclo en curso. */
  contados: number;
  requeridos: number;
  /** Cuántos de la semana actual cuentan (de maxPorSemana). */
  estaSemana: number;
  maxPorSemana: number;
  /** Enviados que esperan aprobación (no cuentan todavía). */
  pendientes: number;
  /** Aprobados que no cuentan (ya iban 2 esa semana, o muy seguidos). */
  noContados: number;
}

/** Fecha YYYY-MM-DD en Chile de un instante ISO. */
export function fechaChile(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * Calcula el avance de una tienda. Orden: semana del envío original y luego
 * fecha de creación, así el resultado no depende del orden en que el
 * supervisor aprobó. Por semana cuentan los primeros `maxPorSemana`; si hay
 * separación mínima, un reporte muy cercano al último que contó no cuenta.
 * Cada `reportesRequeridos` contados se cierra un ciclo y empieza otro.
 */
export function calcularAvance(reportes: ReporteTienda[], config: ConfigObjetivo, semanaActual: string): AvanceObjetivo {
  const aprobados = reportes
    .filter((r) => r.estado === 'aprobado')
    .filter((r) => !config.desde || fechaChile(r.creadoEn) >= config.desde)
    .sort((a, b) => a.semana.localeCompare(b.semana) || a.creadoEn.localeCompare(b.creadoEn));

  const porSemana = new Map<string, number>();
  const contados: ReporteTienda[] = [];
  for (const r of aprobados) {
    const enSemana = porSemana.get(r.semana) ?? 0;
    if (enSemana >= config.maxPorSemana) continue;
    const ultimo = contados[contados.length - 1];
    if (ultimo && config.separacionMinimaDias > 0 && diasEntre(fechaChile(ultimo.creadoEn), fechaChile(r.creadoEn)) < config.separacionMinimaDias) {
      continue;
    }
    porSemana.set(r.semana, enSemana + 1);
    contados.push(r);
  }

  const n = Math.max(1, config.reportesRequeridos);
  const ciclos = [];
  for (let i = n; i <= contados.length; i += n) {
    ciclos.push({ numero: i / n, completadoEn: contados[i - 1].enviadoEn });
  }
  return {
    ciclos,
    contados: contados.length % n,
    requeridos: n,
    estaSemana: porSemana.get(semanaActual) ?? 0,
    maxPorSemana: config.maxPorSemana,
    pendientes: reportes.filter((r) => r.estado === 'enviado').length,
    noContados: aprobados.length - contados.length,
  };
}
