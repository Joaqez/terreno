import * as XLSX from 'xlsx';
import { Incidencia, Producto } from '../types';
import { Indicadores } from './indicadores';
import { estadoLinea, TEXTO_ESTADO, totalLinea } from './reportes';

/**
 * Exportar el tablero a Excel (E7, 2026-12-07). Solo en web (la app es una
 * PWA): arma el archivo en el navegador y lo descarga. Respeta los filtros del
 * tablero. Sin correos ni teléfonos: solo nombres, tiendas, fechas y estados.
 * El EAN es el SKU del catálogo.
 */
const TEXTO_REPORTE = { enviado: 'En revisión', aprobado: 'Aprobado', rechazado: 'Rechazado', requiere_correccion: 'Por corregir' };
const TEXTO_INCIDENCIA = { abierta: 'Abierta', en_gestion: 'En gestión', resuelta: 'Resuelta' };
const fecha = (iso?: string) => (iso ? new Date(iso) : null);

export function exportarTablero(ind: Indicadores, productos: Producto[], nombreArchivo: string) {
  const libro = XLSX.utils.book_new();
  const porId = new Map(productos.map((p) => [p.id, p]));
  const nombreTienda = new Map(ind.tiendas.map((f) => [f.tienda.id, f.tienda.nombre]));
  const cadenaTienda = new Map(ind.tiendas.map((f) => [f.tienda.id, f.cadena]));

  hoja(
    libro,
    'Tiendas',
    ind.tiendas.map((f) => ({
      Tienda: f.tienda.nombre,
      'Id tienda': f.tienda.id,
      Cadena: f.cadena,
      Comuna: f.tienda.comuna,
      'Vendedor asignado': f.vendedorNombre,
      'Personas con cuenta': f.personas,
      'Último reporte': fecha(f.ultimoReporte?.enviadoEn),
      'Estado último reporte': f.ultimoReporte ? TEXTO_REPORTE[f.ultimoReporte.estado] : '',
      'Días desde el último': f.diasDesdeUltimo ?? '',
      Semáforo: f.semaforo,
      'Objetivo: aprobados del ciclo': f.contados,
      'Objetivo: requeridos': f.requeridos,
      'Ciclos completados': f.ciclos,
      'Incidencias sin resolver': f.incidenciasAbiertas,
    }))
  );

  hoja(
    libro,
    'Reportes',
    ind.reportesPeriodo.flatMap((r) =>
      r.stock.map((l) => ({
        'Id reporte': r.id,
        Enviado: fecha(r.enviadoEn),
        Semana: r.semana,
        Tienda: nombreTienda.get(r.tiendaId) ?? r.tiendaId,
        Cadena: cadenaTienda.get(r.tiendaId) ?? '',
        Autor: r.autorNombre,
        'Estado reporte': TEXTO_REPORTE[r.estado],
        Versión: r.version,
        Producto: l.nombre,
        EAN: l.sku,
        Exhibición: l.exhibicion ?? '',
        Bodega: r.bodegaRevisada ? (l.bodega ?? '') : 'No revisada',
        Total: totalLinea(l, r.bodegaRevisada) ?? '',
        Estado: TEXTO_ESTADO[estadoLinea(l, r.bodegaRevisada, porId.get(l.productoId))] || 'OK',
      }))
    )
  );

  hoja(
    libro,
    'Quiebres por producto',
    ind.quiebresPorProducto.map((q) => ({
      Producto: q.nombre,
      EAN: q.sku,
      'Tiendas con quiebre': q.quiebre,
      'Tiendas que deben reponer de bodega': q.reponer,
    }))
  );

  hoja(
    libro,
    'Incidencias',
    ind.incidenciasPeriodo.map((i: Incidencia) => ({
      Código: i.codigo,
      Creada: fecha(i.creadaEn),
      Tienda: nombreTienda.get(i.tiendaId) ?? i.tiendaId,
      Cadena: cadenaTienda.get(i.tiendaId) ?? '',
      Tipo: i.categoria,
      Prioridad: i.prioridad === 'urgente' ? 'Urgente' : 'Normal',
      Estado: TEXTO_INCIDENCIA[i.estado],
      Descripción: i.descripcion,
      Resuelta: fecha(i.resueltaEn),
    }))
  );

  XLSX.writeFile(libro, nombreArchivo, { compression: true });
}

function hoja(libro: XLSX.WorkBook, nombre: string, filas: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(filas.length ? filas : [{ '(sin datos)': '' }], { cellDates: true, dateNF: 'dd-mm-yyyy hh:mm' });
  // Ancho de columnas según el contenido (máx. 45).
  const claves = Object.keys(filas[0] ?? { '(sin datos)': '' });
  ws['!cols'] = claves.map((k) => ({
    wch: Math.min(45, Math.max(k.length, ...filas.map((f) => String(f[k] instanceof Date ? 'dd-mm-yyyy hh:mm' : (f[k] ?? '')).length)) + 2),
  }));
  XLSX.utils.book_append_sheet(libro, ws, nombre);
}
