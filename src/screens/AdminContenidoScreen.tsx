import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, Field, GhostButton, PrimaryButton, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { OPCIONES_VF, problemasContenido, TEXTO_ESTADO_CONTENIDO, TEXTO_TIPO } from '../lib/capacitaciones';
import { elegirArchivoWeb, subirArchivo } from '../lib/storage';
import { cargarIntentos, nombreVisible, nuevoIdContenido, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { Contenido, Cuestionario, IntentoCuestionario, PreguntaCuestionario, TipoContenido } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminContenido'>;

const CAMPOS_CONTENIDO = ['tipo', 'titulo', 'descripcion', 'cuerpo', 'videoUrl', 'archivos', 'cadenas', 'obligatoria', 'cuestionario'] as const;
const preguntaNueva = (): PreguntaCuestionario => ({ texto: '', tipo: 'unica', opciones: ['', ''], correctas: [], explicacion: '' });

/**
 * Crear, editar y aprobar contenido de la biblioteca (E6, 2026-12-07).
 * Flujo: borrador → "Enviar a revisión" → otro supervisor "Aprobar y
 * publicar" (o lo devuelve con un comentario). Cambiar algo de una publicada
 * la vuelve a revisión. Muestra los resultados de su cuestionario.
 */
export default function AdminContenidoScreen({ navigation, route }: Props) {
  const { capacitaciones, guardarContenido, vendedor, vendedoresDisponibles, cargarVendedores } = useTerrenoStore();
  const original = capacitaciones.find((c) => c.id === route.params.contenidoId);
  const yo = useMemo(
    () => ({ id: vendedor.id, nombre: nombreVisible(vendedoresDisponibles.find((v) => v.id === vendedor.id) ?? vendedor) }),
    [vendedor, vendedoresDisponibles]
  );
  const [c, setC] = useState<Contenido>(
    () =>
      original ?? {
        id: nuevoIdContenido(),
        tipo: 'capacitacion',
        titulo: '',
        descripcion: '',
        cuerpo: '',
        videoUrl: '',
        archivos: [],
        cadenas: ['todas'],
        visiblePara: [],
        obligatoria: false,
        cuestionario: null,
        estado: 'borrador',
        creadoPorId: vendedor.id,
        creadoPorNombre: '',
        creadoEn: new Date().toISOString(),
        editadoPorId: vendedor.id,
        editadoPorNombre: '',
        actualizadoEn: new Date().toISOString(),
      }
  );
  const [subiendo, setSubiendo] = useState(false);
  const [comentario, setComentario] = useState('');
  const [devolviendo, setDevolviendo] = useState(false);
  const [intentos, setIntentos] = useState<IntentoCuestionario[] | null>(null);

  useEffect(() => {
    cargarVendedores();
  }, [cargarVendedores]);
  useEffect(() => {
    if (original?.cuestionario && original.estado !== 'borrador') cargarIntentos(original.id).then(setIntentos).catch(() => setIntentos([]));
  }, [original?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiado = !original || CAMPOS_CONTENIDO.some((k) => JSON.stringify(original[k]) !== JSON.stringify(c[k]));
  const problemas = problemasContenido(c);
  const editar = (cambios: Partial<Contenido>) => setC((x) => ({ ...x, ...cambios }));
  const editarCuestionario = (cambios: Partial<Cuestionario>) =>
    setC((x) => ({ ...x, cuestionario: x.cuestionario ? { ...x.cuestionario, ...cambios } : null }));
  const editarPregunta = (i: number, cambios: Partial<PreguntaCuestionario>) =>
    editarCuestionario({ preguntas: c.cuestionario!.preguntas.map((p, j) => (j === i ? { ...p, ...cambios } : p)) });

  /** Guarda con un estado; si cambió el contenido queda a nombre de quien edita. */
  function guardar(estado: Contenido['estado'], extra: Partial<Contenido> = {}, aviso = 'Guardado') {
    const ahora = new Date().toISOString();
    const publicar = estado === 'publicada';
    const nuevo: Contenido = {
      ...c,
      ...(cambiado ? { editadoPorId: yo.id, editadoPorNombre: yo.nombre } : {}),
      ...(original ? {} : { creadoPorId: yo.id, creadoPorNombre: yo.nombre, creadoEn: ahora }),
      estado,
      visiblePara: publicar ? c.cadenas : [],
      actualizadoEn: ahora,
      ...extra,
    };
    // Sin campos undefined (Firestore los rechaza dentro del documento).
    (Object.keys(nuevo) as (keyof Contenido)[]).forEach((k) => nuevo[k] === undefined && delete nuevo[k]);
    guardarContenido(nuevo);
    setC(nuevo);
    avisar(aviso);
    if (!original) navigation.setParams({ contenidoId: nuevo.id });
  }

  async function agregarArchivo() {
    const archivo = await elegirArchivoWeb('application/pdf,image/*');
    if (!archivo) return;
    const esPdf = archivo.type === 'application/pdf';
    if (!esPdf && !archivo.type.startsWith('image/')) return avisar('Solo PDF o imágenes', 'error');
    setSubiendo(true);
    try {
      const nombre = archivo.name.replace(/[^\w.\- ]/g, '_');
      const url = await subirArchivo(archivo, `capacitaciones/${yo.id}/${c.id}/${Date.now()}-${nombre}`, archivo.type);
      editar({ archivos: [...c.archivos, { url, nombre: archivo.name, tipo: esPdf ? 'pdf' : 'imagen' }] });
    } catch (err) {
      console.error(err);
      avisar('No se pudo subir el archivo', 'error');
    } finally {
      setSubiendo(false);
    }
  }

  const puedoAprobar = c.estado === 'en_revision' && c.editadoPorId !== yo.id && !cambiado;
  const tipos: [TipoContenido, string][] = [
    ['capacitacion', 'Capacitación'],
    ['manual', 'Manual'],
    ['ficha', 'Ficha técnica'],
    ['otro', 'Documento'],
  ];
  const cadenas = [
    ['todas', 'Todas'],
    ['copec', 'Copec'],
    ['shell', 'Shell'],
    ['aramco', 'Aramco'],
  ];
  function alternarCadena(v: string) {
    if (v === 'todas') return editar({ cadenas: ['todas'] });
    const sin = c.cadenas.filter((x) => x !== 'todas');
    const nuevas = sin.includes(v) ? sin.filter((x) => x !== v) : [...sin, v];
    editar({ cadenas: nuevas.length ? nuevas : ['todas'] });
  }

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>{original ? c.titulo || '(sin título)' : 'Nuevo contenido'}</Title>
        <Subtitle>
          {original
            ? `Creado por ${c.creadoPorNombre} · editado por ${c.editadoPorNombre}${c.aprobadoPorNombre ? ` · aprobado por ${c.aprobadoPorNombre}` : ''}`
            : 'Lo verán las personas de tienda cuando otro supervisor lo apruebe.'}
        </Subtitle>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Badge tone={c.estado === 'publicada' ? 'done' : c.estado === 'en_revision' ? 'danger' : 'neutral'}>
            {TEXTO_ESTADO_CONTENIDO[c.estado]}
          </Badge>
          {cambiado && original ? <Text style={styles.sinGuardar}>Cambios sin guardar</Text> : null}
        </View>
        {c.comentarioRevision && c.estado === 'borrador' ? (
          <Text style={styles.devuelto}>Devuelto en la revisión: {c.comentarioRevision}</Text>
        ) : null}

        <Text style={styles.etiqueta}>Tipo</Text>
        <Chips opciones={tipos} activos={[c.tipo]} onPress={(v) => editar({ tipo: v as TipoContenido })} />
        <View style={{ height: spacing.md }} />
        <Field label="Título" value={c.titulo} onChangeText={(titulo) => editar({ titulo })} placeholder="Ej: Cómo guardar los productos" />
        <Field label="Descripción corta" value={c.descripcion} onChangeText={(descripcion) => editar({ descripcion })} />
        <Field label="Contenido" value={c.cuerpo} onChangeText={(cuerpo) => editar({ cuerpo })} multiline placeholder="Instrucciones, protocolo, etc." />
        <Field
          label="Link de video (YouTube, Drive…)"
          value={c.videoUrl}
          onChangeText={(videoUrl) => editar({ videoUrl })}
          autoCapitalize="none"
          placeholder="https://…"
        />

        <Text style={styles.etiqueta}>Archivos (PDF o imágenes)</Text>
        {c.archivos.map((a) => (
          <View key={a.url} style={styles.archivo}>
            <Pressable style={{ flex: 1 }} onPress={() => Linking.openURL(a.url)}>
              <Text style={styles.archivoNombre}>
                {a.tipo === 'pdf' ? 'PDF' : 'Imagen'} · {a.nombre}
              </Text>
            </Pressable>
            <TextLink title="Quitar" tone="danger" onPress={() => editar({ archivos: c.archivos.filter((x) => x.url !== a.url) })} />
          </View>
        ))}
        {subiendo ? <ActivityIndicator color={colors.accent} /> : <GhostButton title="+ Subir archivo" onPress={agregarArchivo} />}

        <Text style={styles.etiqueta}>¿Quiénes lo ven?</Text>
        <Chips opciones={cadenas as [string, string][]} activos={c.cadenas} onPress={alternarCadena} />
        <Pressable style={styles.casilla} onPress={() => editar({ obligatoria: !c.obligatoria })}>
          <View style={[styles.cuadrito, c.obligatoria && styles.cuadritoMarcado]}>{c.obligatoria ? <Text style={styles.check}>✓</Text> : null}</View>
          <Text style={styles.casillaTexto}>Obligatoria (se destaca como pendiente hasta completarla)</Text>
        </Pressable>

        {/* Cuestionario */}
        <Text style={styles.etiqueta}>Cuestionario</Text>
        {!c.cuestionario ? (
          <GhostButton
            title="+ Agregar cuestionario"
            onPress={() => editar({ cuestionario: { preguntas: [preguntaNueva()], minimoAprobacion: 80, maxIntentos: 3 } })}
          />
        ) : (
          <>
            <View style={styles.filaCampos}>
              <View style={{ flex: 1 }}>
                <Field
                  label="% para aprobar"
                  keyboardType="numeric"
                  value={String(c.cuestionario.minimoAprobacion)}
                  onChangeText={(t) => editarCuestionario({ minimoAprobacion: Math.min(100, parseInt(t.replace(/\D/g, ''), 10) || 0) })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Intentos (0 = sin límite)"
                  keyboardType="numeric"
                  value={String(c.cuestionario.maxIntentos)}
                  onChangeText={(t) => editarCuestionario({ maxIntentos: parseInt(t.replace(/\D/g, ''), 10) || 0 })}
                />
              </View>
            </View>
            {c.cuestionario.preguntas.map((p, i) => (
              <View key={i} style={styles.pregunta}>
                <View style={styles.preguntaCabecera}>
                  <Text style={styles.preguntaNumero}>Pregunta {i + 1}</Text>
                  <TextLink
                    title="Quitar"
                    tone="danger"
                    onPress={() => editarCuestionario({ preguntas: c.cuestionario!.preguntas.filter((_, j) => j !== i) })}
                  />
                </View>
                <TextInput style={styles.input} value={p.texto} onChangeText={(texto) => editarPregunta(i, { texto })} placeholder="Texto de la pregunta" placeholderTextColor={colors.inkFaint} multiline />
                <Chips
                  opciones={[
                    ['unica', 'Una respuesta'],
                    ['multiple', 'Varias respuestas'],
                    ['vf', 'Verdadero / Falso'],
                  ]}
                  activos={[p.tipo]}
                  onPress={(tipo) =>
                    editarPregunta(i, {
                      tipo: tipo as PreguntaCuestionario['tipo'],
                      opciones: tipo === 'vf' ? OPCIONES_VF : p.tipo === 'vf' ? ['', ''] : p.opciones,
                      correctas: [],
                    })
                  }
                />
                <Text style={styles.ayuda}>Toca el círculo de la(s) respuesta(s) correcta(s).</Text>
                {(p.tipo === 'vf' ? OPCIONES_VF : p.opciones).map((o, k) => {
                  const correcta = p.correctas.includes(k);
                  return (
                    <View key={k} style={styles.opcion}>
                      <Pressable
                        hitSlop={6}
                        style={[styles.circulo, correcta && styles.circuloCorrecto]}
                        onPress={() =>
                          editarPregunta(i, {
                            correctas: p.tipo === 'multiple' ? (correcta ? p.correctas.filter((x) => x !== k) : [...p.correctas, k]) : [k],
                          })
                        }
                      >
                        {correcta ? <Text style={styles.check}>✓</Text> : null}
                      </Pressable>
                      {p.tipo === 'vf' ? (
                        <Text style={styles.opcionTexto}>{o}</Text>
                      ) : (
                        <TextInput
                          style={[styles.input, { flex: 1, marginBottom: 0 }]}
                          value={o}
                          onChangeText={(t) => editarPregunta(i, { opciones: p.opciones.map((x, j) => (j === k ? t : x)) })}
                          placeholder={`Opción ${k + 1}`}
                          placeholderTextColor={colors.inkFaint}
                        />
                      )}
                      {p.tipo !== 'vf' && p.opciones.length > 2 ? (
                        <TextLink
                          title="×"
                          tone="danger"
                          onPress={() =>
                            editarPregunta(i, {
                              opciones: p.opciones.filter((_, j) => j !== k),
                              correctas: p.correctas.filter((x) => x !== k).map((x) => (x > k ? x - 1 : x)),
                            })
                          }
                        />
                      ) : null}
                    </View>
                  );
                })}
                {p.tipo !== 'vf' ? <TextLink title="+ Opción" onPress={() => editarPregunta(i, { opciones: [...p.opciones, ''] })} /> : null}
                <TextInput style={styles.input} value={p.explicacion} onChangeText={(explicacion) => editarPregunta(i, { explicacion })} placeholder="Explicación que se muestra al responder (opcional)" placeholderTextColor={colors.inkFaint} multiline />
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: spacing.lg, justifyContent: 'center', marginTop: spacing.sm }}>
              <TextLink title="+ Agregar pregunta" onPress={() => editarCuestionario({ preguntas: [...c.cuestionario!.preguntas, preguntaNueva()] })} />
              <TextLink title="Quitar cuestionario" tone="danger" onPress={() => editar({ cuestionario: null })} />
            </View>
          </>
        )}

        {/* Acciones */}
        <Text style={styles.etiqueta}>Revisión y publicación</Text>
        {problemas.length && cambiado ? problemas.map((p) => <Text key={p} style={styles.problema}>• {p}</Text>) : null}
        {c.estado === 'publicada' && cambiado ? (
          <Text style={styles.ayuda}>Está publicada: al guardar los cambios vuelve a revisión y deja de verse hasta que otro supervisor la apruebe.</Text>
        ) : null}
        <View style={{ gap: spacing.sm }}>
          {cambiado || c.estado === 'borrador' ? (
            <PrimaryButton
              title="Enviar a revisión"
              disabled={problemas.length > 0}
              onPress={() => guardar('en_revision', { comentarioRevision: '' }, 'Enviado a revisión: lo publica otro supervisor')}
            />
          ) : null}
          {cambiado ? <GhostButton title="Guardar como borrador" onPress={() => guardar('borrador')} /> : null}
          {puedoAprobar ? (
            <>
              <PrimaryButton
                title="Aprobar y publicar"
                onPress={() =>
                  guardar('publicada', { aprobadoPorId: yo.id, aprobadoPorNombre: yo.nombre, aprobadoEn: new Date().toISOString() }, 'Publicado')
                }
              />
              {devolviendo ? (
                <>
                  <TextInput style={styles.input} value={comentario} onChangeText={setComentario} placeholder="¿Qué hay que cambiar?" placeholderTextColor={colors.inkFaint} multiline autoFocus />
                  <GhostButton title="Devolver a borrador" onPress={() => guardar('borrador', { comentarioRevision: comentario.trim() }, 'Devuelto')} />
                </>
              ) : (
                <TextLink title="Devolver con un comentario" tone="danger" onPress={() => setDevolviendo(true)} />
              )}
            </>
          ) : null}
          {c.estado === 'en_revision' && c.editadoPorId === yo.id && !cambiado ? (
            <Text style={styles.ayuda}>Esperando que otro supervisor lo revise y lo publique.</Text>
          ) : null}
          {c.estado === 'publicada' && !cambiado ? (
            <TextLink title="Despublicar (deja de verse)" tone="danger" onPress={() => guardar('despublicada', {}, 'Despublicado')} />
          ) : null}
          {c.estado === 'despublicada' && !cambiado ? (
            c.editadoPorId !== yo.id ? (
              <PrimaryButton
                title="Volver a publicar"
                onPress={() =>
                  guardar('publicada', { aprobadoPorId: yo.id, aprobadoPorNombre: yo.nombre, aprobadoEn: new Date().toISOString() }, 'Publicado')
                }
              />
            ) : (
              <GhostButton title="Enviar a revisión para volver a publicar" onPress={() => guardar('en_revision', {}, 'Enviado a revisión')} />
            )
          ) : null}
        </View>

        {/* Resultados */}
        {original?.cuestionario && intentos ? (
          <>
            <Text style={styles.etiqueta}>Resultados del cuestionario</Text>
            <Text style={styles.ayuda}>
              {new Set(intentos.filter((x) => x.aprobado).map((x) => x.usuarioId)).size} personas aprobadas ·{' '}
              {new Set(intentos.map((x) => x.usuarioId)).size} lo intentaron · {intentos.length} intentos
            </Text>
            {intentos.slice(0, 30).map((x) => (
              <Text key={x.id} style={styles.intento}>
                {new Date(x.en).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} · {x.usuarioNombre} · {x.porcentaje}%{' '}
                {x.aprobado ? '· aprobado' : ''}
              </Text>
            ))}
          </>
        ) : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

function Chips({ opciones, activos, onPress }: { opciones: [string, string][]; activos: string[]; onPress: (v: string) => void }) {
  return (
    <View style={styles.chips}>
      {opciones.map(([v, t]) => (
        <Pressable key={v} style={[styles.chip, activos.includes(v) && styles.chipActivo]} onPress={() => onPress(v)}>
          <Text style={[styles.chipTexto, activos.includes(v) && styles.chipTextoActivo]}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  etiqueta: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: spacing.lg, marginBottom: spacing.sm },
  sinGuardar: { fontSize: 13.5, color: colors.amber, fontWeight: '700' },
  devuelto: { fontSize: 14.5, color: colors.danger, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 38, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.bgElevated },
  chipActivo: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTexto: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  chipTextoActivo: { color: colors.accentInk },
  archivo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  archivoNombre: { fontSize: 14.5, color: colors.accent, fontWeight: '600' },
  casilla: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, marginTop: spacing.sm },
  cuadrito: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: colors.inkSoft, alignItems: 'center', justifyContent: 'center' },
  cuadritoMarcado: { backgroundColor: colors.accent, borderColor: colors.accent },
  check: { color: colors.accentInk, fontWeight: '700', fontSize: 13 },
  casillaTexto: { fontSize: 15, color: colors.ink, flex: 1 },
  filaCampos: { flexDirection: 'row', gap: spacing.md },
  pregunta: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, gap: spacing.sm },
  preguntaCabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  preguntaNumero: { fontSize: 14, fontWeight: '700', color: colors.inkSoft },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: spacing.sm, fontSize: 15.5, color: colors.ink, backgroundColor: colors.bg, minHeight: 42 },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  circulo: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.inkSoft, alignItems: 'center', justifyContent: 'center' },
  circuloCorrecto: { backgroundColor: colors.success, borderColor: colors.success },
  opcionTexto: { fontSize: 15, color: colors.ink },
  ayuda: { fontSize: 13, color: colors.inkFaint },
  problema: { fontSize: 14, color: colors.danger },
  intento: { fontSize: 14, color: colors.ink, paddingVertical: 3 },
});
