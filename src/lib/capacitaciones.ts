import { Contenido, Cuestionario, IntentoCuestionario, PreguntaCuestionario } from '../types';

/** Biblioteca y capacitaciones (E6, 2026-12-07): cálculos sin Firebase. */

export const TEXTO_TIPO: Record<Contenido['tipo'], string> = {
  capacitacion: 'Capacitación',
  manual: 'Manual',
  ficha: 'Ficha técnica',
  otro: 'Documento',
};

export const TEXTO_ESTADO_CONTENIDO: Record<Contenido['estado'], string> = {
  borrador: 'Borrador',
  en_revision: 'Por aprobar',
  publicada: 'Publicada',
  despublicada: 'Despublicada',
};

export const OPCIONES_VF = ['Verdadero', 'Falso'];

/** ¿Respondió bien? Tiene que marcar exactamente las correctas. */
export function respuestaCorrecta(p: PreguntaCuestionario, marcadas: number[]) {
  const a = [...new Set(marcadas)].sort();
  const b = [...p.correctas].sort();
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function corregir(c: Cuestionario, respuestas: number[][]) {
  const correctas = c.preguntas.filter((p, i) => respuestaCorrecta(p, respuestas[i] ?? [])).length;
  const total = c.preguntas.length;
  const porcentaje = total ? Math.round((correctas / total) * 100) : 0;
  return { correctas, total, porcentaje, aprobado: porcentaje >= c.minimoAprobacion };
}

/** Estado de una persona frente a un cuestionario, a partir de sus intentos. */
export function estadoCuestionario(c: Cuestionario, intentos: IntentoCuestionario[]) {
  const aprobado = intentos.some((i) => i.aprobado);
  const mejor = intentos.reduce((m, i) => Math.max(m, i.porcentaje), 0);
  const quedan = c.maxIntentos > 0 ? Math.max(0, c.maxIntentos - intentos.length) : Infinity;
  return { aprobado, mejor, usados: intentos.length, quedan, puedeIntentar: !aprobado && quedan > 0 };
}

/** Problemas que impiden enviar a revisión (contenido incompleto). Vacío = listo. */
export function problemasContenido(c: Pick<Contenido, 'titulo' | 'cadenas' | 'cuestionario' | 'cuerpo' | 'archivos' | 'videoUrl'>) {
  const p: string[] = [];
  if (!c.titulo.trim()) p.push('Falta el título.');
  if (!c.cadenas.length) p.push('Elige a qué cadenas va.');
  if (!c.cuerpo.trim() && !c.archivos.length && !c.videoUrl.trim() && !c.cuestionario) p.push('Agrega texto, un archivo, un video o un cuestionario.');
  if (c.videoUrl.trim() && !/^https?:\/\//i.test(c.videoUrl.trim())) p.push('El link del video tiene que empezar con https://');
  c.cuestionario?.preguntas.forEach((q, i) => {
    if (!q.texto.trim()) p.push(`Pregunta ${i + 1}: falta el texto.`);
    if (q.tipo !== 'vf' && q.opciones.filter((o) => o.trim()).length < 2) p.push(`Pregunta ${i + 1}: necesita al menos 2 opciones.`);
    if (!q.correctas.length) p.push(`Pregunta ${i + 1}: marca la respuesta correcta.`);
    if (q.tipo === 'unica' && q.correctas.length > 1) p.push(`Pregunta ${i + 1}: es de una sola respuesta, marca solo una correcta.`);
  });
  if (c.cuestionario && !c.cuestionario.preguntas.length) p.push('El cuestionario no tiene preguntas.');
  return p;
}
