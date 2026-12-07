/**
 * Pruebas del cálculo de objetivos (src/lib/objetivos.ts) y de la semana en
 * hora de Chile (src/lib/reportes.ts). No usa Firebase.
 *
 * Uso: npm run probar:objetivos   (sale con código 1 si algo falla)
 */
import { calcularAvance, fechaChile, OBJETIVO_POR_DEFECTO } from '../src/lib/objetivos';
import { semanaISO } from '../src/lib/reportes';
import { EstadoReporte, ReporteTienda } from '../src/types';

let fallas = 0;
function igual(nombre: string, obtenido: unknown, esperado: unknown) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallas++;
  console.log(`  ${ok ? 'ok   ' : 'FALLA'} ${nombre}${ok ? '' : ` → obtuve ${JSON.stringify(obtenido)}, esperaba ${JSON.stringify(esperado)}`}`);
}

let n = 0;
/** Reporte creado en una fecha (YYYY-MM-DD, mediodía en Chile). */
function rep(fecha: string, estado: EstadoReporte = 'aprobado', extra: Partial<ReporteTienda> = {}): ReporteTienda {
  const creadoEn = `${fecha}T15:00:00.000Z`;
  return {
    id: `r${++n}`,
    tiendaId: 't',
    autorId: 'a',
    autorNombre: 'A',
    creadoEn,
    enviadoEn: creadoEn,
    semana: semanaISO(fecha),
    stock: [],
    bodegaRevisada: true,
    exhibicion: [],
    fotos: [],
    observaciones: '',
    estado,
    version: 1,
    ...extra,
  };
}
const C = OBJETIVO_POR_DEFECTO;
const SEMANA = semanaISO('2026-12-09');

console.log('Semana en hora de Chile');
igual('lunes 7 dic 2026 es la semana 50', semanaISO('2026-12-07'), '2026-W50');
igual('domingo 6 dic 2026 es la semana 49', semanaISO('2026-12-06'), '2026-W49');
igual('domingo 13 dic sigue en la semana 50', semanaISO('2026-12-13'), '2026-W50');
igual('lunes 7 dic 02:30 UTC todavía es domingo 6 en Chile', fechaChile('2026-12-07T02:30:00Z'), '2026-12-06');
igual('lunes 7 dic 03:30 UTC ya es lunes en Chile', fechaChile('2026-12-07T03:30:00Z'), '2026-12-07');
igual('fin de año: 31 dic 2026 es la semana 53', semanaISO('2026-12-31'), '2026-W53');
igual('1 ene 2027 sigue en la semana 53 de 2026', semanaISO('2027-01-01'), '2026-W53');

console.log('Objetivo');
{
  const a = calcularAvance([rep('2026-12-07'), rep('2026-12-08'), rep('2026-12-09')], C, SEMANA);
  igual('3 aprobados en una semana: cuentan 2', a.contados, 2);
  igual('...y 1 no cuenta', a.noContados, 1);
  igual('...esta semana: 2 de 2', [a.estaSemana, a.maxPorSemana], [2, 2]);
}
{
  const ocho = ['2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25', '2026-11-30', '2026-12-02', '2026-12-07', '2026-12-09'].map((f) =>
    rep(f)
  );
  const a = calcularAvance(ocho, C, SEMANA);
  igual('8 aprobados en 4 semanas: 1 ciclo completo', a.ciclos.length, 1);
  igual('...y el ciclo siguiente parte en 0', a.contados, 0);
  igual('...el ciclo se cerró con el reporte del 9 dic', a.ciclos[0].completadoEn.slice(0, 10), '2026-12-09');
  const nueve = calcularAvance([...ocho, rep('2026-12-14')], C, SEMANA);
  igual('un 9.º reporte en otra semana inicia el ciclo 2 con 1', [nueve.ciclos.length, nueve.contados], [1, 1]);
}
{
  const a = calcularAvance([rep('2026-12-07', 'rechazado'), rep('2026-12-08', 'aprobado')], C, SEMANA);
  igual('un rechazado no suma', a.contados, 1);
}
{
  const a = calcularAvance([rep('2026-12-07', 'enviado'), rep('2026-12-08', 'requiere_correccion'), rep('2026-12-08')], C, SEMANA);
  igual('enviados y por corregir no suman', a.contados, 1);
  igual('...los enviados aparecen como pendientes', a.pendientes, 1);
}
{
  const a = calcularAvance([rep('2026-12-07', 'aprobado', { version: 2 })], C, SEMANA);
  igual('una corrección aprobada (versión 2) cuenta una sola vez', a.contados, 1);
}
{
  const lista = [rep('2026-12-07'), rep('2026-12-08'), rep('2026-12-09'), rep('2026-11-30')];
  const a = calcularAvance(lista, C, SEMANA);
  const b = calcularAvance([...lista].reverse(), C, SEMANA);
  igual('el orden en que se aprobaron no cambia el resultado', [b.contados, b.noContados], [a.contados, a.noContados]);
  igual('...cuentan 2 de esta semana + 1 de la anterior', a.contados, 3);
}
{
  const conSeparacion = { ...C, separacionMinimaDias: 2 };
  const a = calcularAvance([rep('2026-12-07'), rep('2026-12-08'), rep('2026-12-10')], conSeparacion, SEMANA);
  igual('separación de 2 días: el del día siguiente no cuenta', [a.contados, a.noContados], [2, 1]);
}
{
  const a = calcularAvance([rep('2026-11-30'), rep('2026-12-07')], { ...C, desde: '2026-12-01' }, SEMANA);
  igual('"desde": los reportes anteriores no cuentan', a.contados, 1);
}
{
  const a = calcularAvance([rep('2026-12-07'), rep('2026-12-08')], { ...C, reportesRequeridos: 2, maxPorSemana: 3 }, SEMANA);
  igual('configurable: con 2 requeridos, 2 aprobados cierran un ciclo', [a.ciclos.length, a.contados], [1, 0]);
}

console.log(fallas ? `\n${fallas} FALLA(S)` : '\nTodo ok');
process.exit(fallas ? 1 : 0);
