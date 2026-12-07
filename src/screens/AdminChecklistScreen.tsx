import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, Field, PrimaryButton, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { Ionicons } from '@expo/vector-icons';
import { avisar } from '../lib/avisos';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { PreguntaMantencion } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminChecklist'>;

/**
 * Preguntas del checklist de mantención (colección `preguntasMantencion`).
 * Las preguntas no se borran, se desactivan: así el historial queda
 * coherente (igual cada visita guarda una copia del texto que se respondió).
 */
export default function AdminChecklistScreen({ navigation }: Props) {
  const { preguntasMantencion, crearPreguntaMantencion, actualizarPreguntaMantencion, moverPreguntaMantencion } =
    useTerrenoStore();
  const [nueva, setNueva] = useState('');
  const [editando, setEditando] = useState<PreguntaMantencion | null>(null);
  const [textoEditado, setTextoEditado] = useState('');

  const activas = preguntasMantencion.filter((p) => p.activa).length;

  function agregar() {
    if (!nueva.trim()) return;
    crearPreguntaMantencion(nueva);
    setNueva('');
    avisar('Pregunta agregada');
  }

  return (
    <Screen>
      <Title>Checklist de mantención</Title>
      <Subtitle>
        {activas} {activas === 1 ? 'pregunta activa' : 'preguntas activas'}. Se responden con Sí / No / No aplica. Cada
        pregunta puede ir en las visitas de los vendedores, en el reporte de las personas de tienda, o en ambos. Si no
        hay ninguna para uno de ellos, ese paso se salta.
      </Subtitle>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {preguntasMantencion.map((p, i) => (
          <View key={p.id} style={[styles.fila, !p.activa && { opacity: 0.55 }]}>
            <View style={styles.flechas}>
              <Pressable hitSlop={6} disabled={i === 0} onPress={() => moverPreguntaMantencion(p.id, -1)}>
                <Ionicons name="chevron-up" size={22} color={i === 0 ? colors.border : colors.accent} />
              </Pressable>
              <Pressable
                hitSlop={6}
                disabled={i === preguntasMantencion.length - 1}
                onPress={() => moverPreguntaMantencion(p.id, 1)}
              >
                <Ionicons
                  name="chevron-down"
                  size={22}
                  color={i === preguntasMantencion.length - 1 ? colors.border : colors.accent}
                />
              </Pressable>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.texto}>{p.texto}</Text>
              {!p.activa ? <Badge tone="neutral">Desactivada</Badge> : null}
              {/* Dónde se pregunta (E2): visitas de vendedores y/o reporte de tiendas. */}
              <View style={styles.donde}>
                <Casilla
                  texto="Visitas de vendedores"
                  marcada={p.paraVendedores !== false}
                  onPress={() => actualizarPreguntaMantencion(p.id, { paraVendedores: p.paraVendedores === false })}
                />
                <Casilla
                  texto="Reporte de tiendas"
                  marcada={p.paraTiendas === true}
                  onPress={() => actualizarPreguntaMantencion(p.id, { paraTiendas: p.paraTiendas !== true })}
                />
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', gap: spacing.sm }}>
              <TextLink
                title="Editar"
                onPress={() => {
                  setEditando(p);
                  setTextoEditado(p.texto);
                }}
              />
              <TextLink
                title={p.activa ? 'Desactivar' : 'Activar'}
                tone={p.activa ? 'danger' : 'accent'}
                onPress={() => {
                  actualizarPreguntaMantencion(p.id, { activa: !p.activa });
                  avisar(p.activa ? 'Pregunta desactivada' : 'Pregunta activada');
                }}
              />
            </View>
          </View>
        ))}

        <View style={{ marginTop: spacing.lg }}>
          <Field label="Nueva pregunta" placeholder="Ej: ¿La luz del exhibidor funciona?" value={nueva} onChangeText={setNueva} />
          <PrimaryButton title="Agregar pregunta" disabled={!nueva.trim()} onPress={agregar} />
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={!!editando} transparent animationType="slide" onRequestClose={() => setEditando(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitulo}>Editar pregunta</Text>
            <TextInput style={styles.input} value={textoEditado} onChangeText={setTextoEditado} multiline autoFocus />
            <Text style={styles.ayuda}>Las visitas ya registradas conservan el texto con que se respondieron.</Text>
            <PrimaryButton
              title="Guardar"
              disabled={!textoEditado.trim()}
              onPress={() => {
                if (editando) actualizarPreguntaMantencion(editando.id, { texto: textoEditado });
                setEditando(null);
                avisar('Pregunta guardada');
              }}
            />
            <Pressable onPress={() => setEditando(null)} style={{ marginTop: spacing.md, alignItems: 'center' }}>
              <Text style={{ color: colors.inkSoft, fontWeight: '600' }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Casilla({ texto, marcada, onPress }: { texto: string; marcada: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.casilla} onPress={onPress} hitSlop={4}>
      <View style={[styles.cuadrito, marcada && styles.cuadritoMarcado]}>
        {marcada ? <Text style={styles.check}>✓</Text> : null}
      </View>
      <Text style={styles.casillaTexto}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  donde: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: 4 },
  casilla: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  cuadrito: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.inkSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cuadritoMarcado: { backgroundColor: colors.accent, borderColor: colors.accent },
  check: { color: colors.accentInk, fontWeight: '700', fontSize: 12 },
  casillaTexto: { fontSize: 13.5, color: colors.inkSoft },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  flechas: { gap: 6, alignItems: 'center' },
  flecha: { fontSize: 14.5, color: colors.accent },
  flechaOff: { color: colors.border },
  texto: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  overlay: { flex: 1, backgroundColor: 'rgba(15,25,22,0.42)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, width: '100%', maxWidth: 760, alignSelf: 'center' },
  sheetTitulo: { fontWeight: '700', fontSize: 17.5, marginBottom: spacing.md, color: colors.ink },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.md,
    fontSize: 16,
    color: colors.ink,
    minHeight: 70,
    textAlignVertical: 'top',
  },
  ayuda: { fontSize: 13.5, color: colors.inkFaint, marginTop: spacing.sm, marginBottom: spacing.lg },
});
