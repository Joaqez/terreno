import { Incidencia, Producto, ReporteTienda, Tienda, Vendedor } from '../types';
import { cadenaDeTienda } from './catalogo';
import { calcularAvance, ConfigObjetivo } from './objetivos';
import { estadoLinea } from './reportes';

/**
 * Indicadores del tablero "Gestión de tiendas" (E7, 2026-12-07). Todo se
 * calcula en el panel a partir de lo que ya está cargado (tiendas, cuentas,
 * últimos 500 reportes, incidencias): no hay datos agregados guardados.
 * Participan las tiendas que tienen al menos una persona de tienda activa.
 */
export interface Filtros {
  cadena: 'todas' | 'copec' | 'shell' | 'aramco';
  /** uid del vendedor asignado; '' = todos. */
  vendedorId: string;
  /** Período para reportes e incidencias resueltas. */
  dias: 7 | 30 | 90;
  incluirPrueba: boolean;
}

export type Semaforo = 'verde' | 'amarillo' | 'rojo';

export interface FilaTienda {
  tienda: Tienda;
  cadena: string;
  vendedorNombre: string;
  personas: number;
  ultimoReporte?: ReporteTienda;
  diasDesdeUltimo: number | null;
  semaforo: Semaforo;
  contados: number;
  requeridos: number;
  ciclos: number;
  aprobadoEstaSemana: boolean;
  incidenciasAbiertas: number;
}

export interface Indicadores {
  tiendas: FilaTienda[];
  personasActivas: number;
  reportes: { recibidos: number; aprobados: number; pendientes: number; rechazados: number; porCorregir: number };
  /** Tiendas con al menos un reporte aprobado esta semana / tiendas participantes. */
  cumplimientoSemanal: { conAprobado: number; total: number };
  incidencias: { abiertas: number; urgentes: number; resueltasPeriodo: number };
  ciclosCompletados: number;
  /** Del último reporte aprobado de cada tienda: en cuántas hay quiebre o hay que reponer de bodega. */
  quiebresPorProducto: { productoId: string; nombre: string; sku: string; quiebre: number; reponer: number }[];
  porCadena: { cadena: string; total: number; conAprobado: number }[];
  porVendedor: { vendedor: string; total: number; conAprobado: number }[];
  reportesPeriodo: ReporteTienda[];
  incidenciasPeriodo: Incidencia[];
}

const NOMBRE_CADENA: Record<string, string> = { copec: 'Copec', shell: 'Shell', aramco: 'Aramco', otra: 'Otra' };
export const nombreCadena = (t: Tienda) => NOMBRE_CADENA[cadenaDeTienda(t)];

export function calcularIndicadores(args: {
  tiendas: Tienda[];
  cuentas: Vendedor[];
  reportes: ReporteTienda[];
  incidencias: Incidencia[];
  productos: Producto[];
  config: ConfigObjetivo;
  filtros: Filtros;
  semanaActual: string;
  ahora?: number;
}): Indicadores {
  const { tiendas, cuentas, reportes, incidencias, productos, config, filtros, semanaActual } = args;
  const ahora = args.ahora ?? Date.now();
  const desde = new Date(ahora - filtros.dias * 86400000).toISOString();
  const nombreVendedor = (id?: string) => {
    const v = cuentas.find((c) => c.id === id);
    if (!v) return 'Sin asignar';
    const n = v.nombre.includes('@') ? v.nombre.split('@')[0] : v.nombre;
    return n.charAt(0).toUpperCase() + n.slice(1);
  };

  // Tiendas participantes: con al menos una persona de tienda activa.
  const personasPorTienda = new Map<string, number>();
  for (const c of cuentas) {
    if (c.rol === 'externo' && c.activo !== false && c.tiendaId) {
      personasPorTienda.set(c.tiendaId, (personasPorTienda.get(c.tiendaId) ?? 0) + 1);
    }
  }
  const participantes = tiendas.filter(
    (t) =>
      personasPorTienda.has(t.id) &&
      (filtros.incluirPrueba || !t.id.endsWith('-prueba')) &&
      (filtros.cadena === 'todas' || cadenaDeTienda(t) === filtros.cadena) &&
      (!filtros.vendedorId || t.vendedorAsignadoId === filtros.vendedorId)
  );
  const ids = new Set(participantes.map((t) => t.id));
  const reportesTiendas = reportes.filter((r) => ids.has(r.tiendaId));
  const incidenciasTiendas = incidencias.filter((i) => ids.has(i.tiendaId));

  const filas: FilaTienda[] = participantes.map((tienda) => {
    const deTienda = reportesTiendas
      .filter((r) => r.tiendaId === tienda.id)
      .sort((a, b) => b.enviadoEn.localeCompare(a.enviadoEn));
    const ultimo = deTienda.find((r) => r.estado !== 'rechazado');
    const dias = ultimo ? Math.floor((ahora - Date.parse(ultimo.enviadoEn)) / 86400000) : null;
    const avance = calcularAvance(deTienda, config, semanaActual);
    return {
      tienda,
      cadena: nombreCadena(tienda),
      vendedorNombre: nombreVendedor(tienda.vendedorAsignadoId),
      personas: personasPorTienda.get(tienda.id) ?? 0,
      ultimoReporte: ultimo,
      diasDesdeUltimo: dias,
      // Verde: reportó en los últimos 7 días; amarillo: 8 a 14; rojo: más o nunca.
      semaforo: dias == null ? 'rojo' : dias <= 7 ? 'verde' : dias <= 14 ? 'amarillo' : 'rojo',
      contados: avance.contados,
      requeridos: avance.requeridos,
      ciclos: avance.ciclos.length,
      aprobadoEstaSemana: deTienda.some((r) => r.estado === 'aprobado' && r.semana === semanaActual),
      incidenciasAbiertas: incidenciasTiendas.filter((i) => i.tiendaId === tienda.id && i.estado !== 'resuelta').length,
    };
  });

  const reportesPeriodo = reportesTiendas.filter((r) => r.enviadoEn >= desde);
  const cuenta = (estado: ReporteTienda['estado']) => reportesPeriodo.filter((r) => r.estado === estado).length;

  // Quiebres: del último reporte aprobado de cada tienda.
  const porProducto = new Map<string, { productoId: string; nombre: string; sku: string; quiebre: number; reponer: number }>();
  const productoPorId = new Map(productos.map((p) => [p.id, p]));
  for (const t of participantes) {
    const aprobado = reportesTiendas
      .filter((r) => r.tiendaId === t.id && r.estado === 'aprobado')
      .sort((a, b) => b.enviadoEn.localeCompare(a.enviadoEn))[0];
    if (!aprobado) continue;
    for (const l of aprobado.stock) {
      const e = estadoLinea(l, aprobado.bodegaRevisada, productoPorId.get(l.productoId));
      if (e !== 'quiebre' && e !== 'reponer') continue;
      const fila = porProducto.get(l.productoId) ?? { productoId: l.productoId, nombre: l.nombre, sku: l.sku, quiebre: 0, reponer: 0 };
      fila[e]++;
      porProducto.set(l.productoId, fila);
    }
  }

  const agrupar = (clave: (f: FilaTienda) => string) => {
    const m = new Map<string, { total: number; conAprobado: number }>();
    for (const f of filas) {
      const k = clave(f);
      const g = m.get(k) ?? { total: 0, conAprobado: 0 };
      g.total++;
      if (f.aprobadoEstaSemana) g.conAprobado++;
      m.set(k, g);
    }
    return [...m.entries()].map(([k, g]) => ({ k, ...g })).sort((a, b) => b.total - a.total);
  };

  return {
    tiendas: filas.sort((a, b) => ORDEN_SEMAFORO[a.semaforo] - ORDEN_SEMAFORO[b.semaforo] || a.tienda.nombre.localeCompare(b.tienda.nombre)),
    personasActivas: participantes.reduce((s, t) => s + (personasPorTienda.get(t.id) ?? 0), 0),
    reportes: {
      recibidos: reportesPeriodo.length,
      aprobados: cuenta('aprobado'),
      pendientes: cuenta('enviado'),
      rechazados: cuenta('rechazado'),
      porCorregir: cuenta('requiere_correccion'),
    },
    cumplimientoSemanal: { conAprobado: filas.filter((f) => f.aprobadoEstaSemana).length, total: filas.length },
    incidencias: {
      abiertas: incidenciasTiendas.filter((i) => i.estado !== 'resuelta').length,
      urgentes: incidenciasTiendas.filter((i) => i.estado !== 'resuelta' && i.prioridad === 'urgente').length,
      resueltasPeriodo: incidenciasTiendas.filter((i) => i.estado === 'resuelta' && (i.resueltaEn ?? i.actualizadaEn) >= desde).length,
    },
    ciclosCompletados: filas.reduce((s, f) => s + f.ciclos, 0),
    quiebresPorProducto: [...porProducto.values()].sort((a, b) => b.quiebre - a.quiebre || b.reponer - a.reponer),
    porCadena: agrupar((f) => f.cadena).map(({ k, ...g }) => ({ cadena: k, ...g })),
    porVendedor: agrupar((f) => f.vendedorNombre).map(({ k, ...g }) => ({ vendedor: k, ...g })),
    reportesPeriodo,
    incidenciasPeriodo: incidenciasTiendas.filter((i) => i.estado !== 'resuelta' || (i.resueltaEn ?? i.actualizadaEn) >= desde),
  };
}

const ORDEN_SEMAFORO: Record<Semaforo, number> = { rojo: 0, amarillo: 1, verde: 2 };
