import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { corregir, estadoCuestionario, OPCIONES_VF, respuestaCorrecta } from '../lib/capacitaciones';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Cuestionario'>;

/**
 * Cuestionario de una capacitación (E6, 2026-12-07): todas las preguntas en
 * una página; al enviar se corrige en el celular (decisión del usuario),
 * se guarda el intento y se muestra qué estuvo bien con su explicación.
 */
export default function CuestionarioScreen({ navigation, route }: Props) {
  const { capacitaciones, misIntentos, registrarIntento } = useTerrenoStore();
  const c = capacitaciones.find((x) => x.id === route.params.contenidoId);
  const [respuestas, setRespuestas] = useState<number[][]>([]);
  const [resultado, setResultado] = useState<ReturnType<typeof corregir> | null>(null);

  if (!c?.cuestionario) {
    return (
      <Screen>
        <Title>No disponible</Title>
      </Screen>
    );
  }
  const q = c.cuestionario;
  const estado = estadoCuestionario(q, misIntentos.filter((i) => i.capacitacionId === c.id));
  const faltan = q.preguntas.filter((_, i) => !(respuestas[i]?.length)).length;

  function marcar(i: number, k: number, multiple: boolean) {
    if (resultado) return;
    setRespuestas((r) => {
      const copia = [...r];
      const actual = copia[i] ?? [];
      copia[i] = multiple ? (actual.includes(k) ? actual.filter((x) => x !== k) : [...actual, k]) : [k];
      return copia;
    });
  }

  function enviar() {
    const r = corregir(q, respuestas);
    registrarIntento(c!.id, q.preguntas.map((_, i) => respuestas[i] ?? []), r);
    setResultado(r);
    avisar(r.aprobado ? '¡Aprobado!' : 'No alcanzaste el mínimo', r.aprobado ? 'ok' : 'error');
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Title>{c.titulo}</Title>
        <Subtitle>
          {resultado
            ? `Resultado: ${resultado.correctas} de ${resultado.total} (${resultado.porcentaje}%) · ${resultado.aprobado ? 'aprobado' : `necesitas ${q.minimoAprobacion}%`}`
            : `Responde las ${q.preguntas.length} preguntas. Necesitas ${q.minimoAprobacion}% para aprobar.`}
        </Subtitle>

        {resultado ? (
          <View style={[styles.resultado, resultado.aprobado ? styles.aprobado : styles.reprobado]}>
            <Text style={styles.resultadoTexto}>
              {resultado.aprobado ? '¡Aprobaste!' : 'Esta vez no alcanzó.'} {resultado.porcentaje}%
            </Text>
          </View>
        ) : null}

        {q.preguntas.map((p, i) => {
          const opciones = p.tipo === 'vf' ? OPCIONES_VF : p.opciones;
          const marcadas = respuestas[i] ?? [];
          const bien = resultado ? respuestaCorrecta(p, marcadas) : null;
          return (
            <View key={i} style={styles.pregunta}>
              <Text style={styles.preguntaTexto}>
                {i + 1}. {p.texto}
              </Text>
              {p.tipo === 'multiple' ? <Text style={styles.ayuda}>Puede haber más de una correcta.</Text> : null}
              {opciones.map((o, k) => {
                const marcada = marcadas.includes(k);
                const correcta = p.correctas.includes(k);
                return (
                  <Pressable
                    key={k}
                    style={[
                      styles.opcion,
                      marcada && styles.opcionMarcada,
                      resultado && correcta && styles.opcionCorrecta,
                      resultado && marcada && !correcta && styles.opcionIncorrecta,
                    ]}
                    onPress={() => marcar(i, k, p.tipo === 'multiple')}
                  >
                    <View style={[styles.marca, p.tipo === 'multiple' ? styles.cuadrada : styles.redonda, marcada && styles.marcaActiva]} />
                    <Text style={styles.opcionTexto}>{o}</Text>
                  </Pressable>
                );
              })}
              {resultado ? (
                <Text style={[styles.correccion, { color: bien ? colors.success : colors.danger }]}>
                  {bien ? 'Correcta' : 'Incorrecta'}
                  {p.explicacion ? ` · ${p.explicacion}` : ''}
                </Text>
              ) : null}
            </View>
          );
        })}
        <View style={{ height: spacing.lg }} />
      </ScrollView>
      <View style={{ paddingTop: spacing.md }}>
        {resultado ? (
          !resultado.aprobado && estado.puedeIntentar ? (
            <PrimaryButton
              title="Intentar de nuevo"
              onPress={() => {
                setRespuestas([]);
                setResultado(null);
              }}
            />
          ) : (
            <PrimaryButton title="Volver" onPress={() => navigation.goBack()} />
          )
        ) : (
          <>
            {faltan ? <Text style={styles.faltan}>Faltan {faltan} por responder</Text> : null}
            <PrimaryButton title="Enviar respuestas" disabled={faltan > 0 || !estado.puedeIntentar} onPress={enviar} />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  resultado: { borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  aprobado: { backgroundColor: colors.successSoft },
  reprobado: { backgroundColor: colors.dangerSoft },
  resultadoTexto: { fontSize: 17, fontWeight: '800', color: colors.ink },
  pregunta: { paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing.sm },
  preguntaTexto: { fontSize: 16, fontWeight: '600', color: colors.ink },
  ayuda: { fontSize: 13, color: colors.inkFaint },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.bgElevated },
  opcionMarcada: { borderColor: colors.accent },
  opcionCorrecta: { borderColor: colors.success, backgroundColor: colors.successSoft },
  opcionIncorrecta: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  marca: { width: 20, height: 20, borderWidth: 1.5, borderColor: colors.inkSoft },
  redonda: { borderRadius: 10 },
  cuadrada: { borderRadius: 4 },
  marcaActiva: { backgroundColor: colors.accent, borderColor: colors.accent },
  opcionTexto: { fontSize: 15.5, color: colors.ink, flex: 1 },
  correccion: { fontSize: 14, fontWeight: '600' },
  faltan: { fontSize: 14, color: colors.inkSoft, textAlign: 'center', marginBottom: spacing.sm },
});
