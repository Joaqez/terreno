import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { siguientePaso } from '../components/BarraReporte';
import { PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { enReporteTienda } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { ItemChecklist, RespuestaChecklist } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ReporteExhibidor'>;

const OPCIONES: { valor: RespuestaChecklist; texto: string }[] = [
  { valor: 'si', texto: 'Sí' },
  { valor: 'no', texto: 'No' },
  { valor: 'na', texto: 'No aplica' },
];

/**
 * Paso 2 del reporte de tienda (E2): estado del exhibidor. Son las preguntas
 * del checklist de mantención marcadas "reporte de tiendas" en el panel
 * (AdminChecklistScreen). Igual que en la visita: todas obligatorias y un
 * "No" pide escribir cuál es el problema.
 */
export default function ReporteExhibidorScreen({ navigation }: Props) {
  const { borradorReporte: b, actualizarBorradorReporte, preguntasMantencion } = useTerrenoStore();
  const preguntas = preguntasMantencion.filter(enReporteTienda);
  if (!b) return null;

  const respuesta = (id: string) => b.exhibicion.find((i) => i.preguntaId === id);
  const pendiente = (id: string) => {
    const r = respuesta(id);
    return !r || (r.respuesta === 'no' && !r.comentario?.trim());
  };
  const faltan = preguntas.filter((p) => pendiente(p.id)).length;

  function responder(preguntaId: string, cambios: Partial<ItemChecklist>) {
    const pregunta = preguntas.find((p) => p.id === preguntaId)!;
    const anterior = respuesta(preguntaId);
    const nueva: ItemChecklist = {
      preguntaId,
      pregunta: pregunta.texto,
      respuesta: anterior?.respuesta ?? 'si',
      ...(anterior?.comentario != null ? { comentario: anterior.comentario } : {}),
      ...cambios,
    };
    // Sin comentario si no es "No" (Firestore rechaza undefined en arrays).
    if (nueva.respuesta !== 'no') delete nueva.comentario;
    // Se guardan en el orden de las preguntas y solo las que siguen vigentes.
    const exhibicion = preguntas
      .map((p) => (p.id === preguntaId ? nueva : respuesta(p.id)))
      .filter((x): x is ItemChecklist => !!x);
    actualizarBorradorReporte({ exhibicion });
  }

  return (
    <Screen>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>Estado del exhibidor</Title>
        <Subtitle>Responde todas. Si algo está mal, cuenta qué pasa.</Subtitle>
        {preguntas.map((p, i) => {
          const r = respuesta(p.id);
          return (
            <View key={p.id} style={styles.pregunta}>
              <Text style={styles.preguntaTexto}>
                {i + 1}. {p.texto}
              </Text>
              <View style={styles.opciones}>
                {OPCIONES.map((o) => {
                  const activa = r?.respuesta === o.valor;
                  return (
                    <Pressable
                      key={o.valor}
                      style={[styles.opcion, activa && estiloActivo[o.valor]]}
                      onPress={() => responder(p.id, { respuesta: o.valor })}
                    >
                      <Text style={[styles.opcionTexto, activa && styles.opcionTextoActivo]}>{o.texto}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {r?.respuesta === 'no' ? (
                <TextInput
                  style={styles.comentario}
                  placeholder="¿Cuál es el problema?"
                  placeholderTextColor={colors.inkFaint}
                  value={r.comentario ?? ''}
                  onChangeText={(comentario) => responder(p.id, { comentario })}
                  multiline
                />
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.pie}>
        {faltan ? <Text style={styles.faltan}>Faltan {faltan} por completar</Text> : null}
        <PrimaryButton
          title="Continuar"
          disabled={faltan > 0}
          onPress={() => navigation.navigate(siguientePaso('ReporteExhibidor', preguntas.length > 0))}
        />
      </View>
    </Screen>
  );
}

const estiloActivo = StyleSheet.create({
  si: { backgroundColor: colors.success, borderColor: colors.success },
  no: { backgroundColor: colors.danger, borderColor: colors.danger },
  na: { backgroundColor: colors.inkSoft, borderColor: colors.inkSoft },
});

const styles = StyleSheet.create({
  pregunta: { paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  preguntaTexto: { fontSize: 16, fontWeight: '600', color: colors.ink, marginBottom: spacing.sm },
  opciones: { flexDirection: 'row', gap: spacing.sm },
  opcion: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgElevated,
  },
  opcionTexto: { fontWeight: '700', fontSize: 15, color: colors.inkSoft },
  opcionTextoActivo: { color: colors.accentInk },
  comentario: {
    marginTop: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.danger,
    borderRadius: radius.sm,
    padding: spacing.sm,
    minHeight: 60,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.bgElevated,
    textAlignVertical: 'top',
  },
  pie: { paddingTop: spacing.md, gap: spacing.sm },
  faltan: { fontSize: 14, color: colors.inkSoft, textAlign: 'center' },
});
