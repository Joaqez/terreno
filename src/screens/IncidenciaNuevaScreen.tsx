import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GhostButton, PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { takePhoto } from '../lib/camera';
import { subirFoto } from '../lib/storage';
import { nuevoIdIncidencia, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { CATEGORIAS_INCIDENCIA, Incidencia } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'IncidenciaNueva'>;

const MAXIMO_FOTOS = 3;

/**
 * "Reportar un problema" de la persona de tienda (E5, 2026-12-07): tipo,
 * qué pasa, si es urgente y fotos opcionales. Sin límite: aparte de los
 * reportes y de los objetivos.
 */
export default function IncidenciaNuevaScreen({ navigation }: Props) {
  const { vendedor, crearIncidencia } = useTerrenoStore();
  const [id] = useState(nuevoIdIncidencia);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [prioridad, setPrioridad] = useState<Incidencia['prioridad']>('normal');
  const [fotos, setFotos] = useState<Incidencia['fotos']>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function tomarFoto() {
    const uri = await takePhoto();
    if (!uri) return;
    setError(null);
    setSubiendo(true);
    try {
      const url = await subirFoto(uri, `incidencias/${vendedor.id}/${id}/${Date.now()}.jpg`);
      setFotos((f) => [...f, { url, tomadaEn: new Date().toISOString() }]);
    } catch (err) {
      const codigo = (err as { code?: string })?.code;
      setError(`No se pudo subir la foto. Revisa tu conexión.${codigo ? ` (código: ${codigo})` : ''}`);
    } finally {
      setSubiendo(false);
    }
  }

  function enviar() {
    if (!categoria) return;
    const incidencia = crearIncidencia({ id, categoria, descripcion, prioridad, fotos });
    if (!incidencia) return;
    avisar('Problema reportado');
    navigation.replace('IncidenciaDetalle', { incidenciaId: incidencia.id });
  }

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>Reportar un problema</Title>
        <Subtitle>Brand On lo verá y te responderá aquí mismo.</Subtitle>

        <Text style={styles.etiqueta}>¿Qué tipo de problema?</Text>
        <View style={styles.chips}>
          {CATEGORIAS_INCIDENCIA.map((c) => (
            <Pressable key={c} style={[styles.chip, categoria === c && styles.chipActivo]} onPress={() => setCategoria(c)}>
              <Text style={[styles.chipTexto, categoria === c && styles.chipTextoActivo]}>{c}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.etiqueta}>¿Qué pasa?</Text>
        <TextInput
          style={styles.descripcion}
          placeholder="Cuéntanos con detalle. Ej: la luz del exhibidor no prende desde el lunes."
          placeholderTextColor={colors.inkFaint}
          value={descripcion}
          onChangeText={setDescripcion}
          multiline
        />

        <Text style={styles.etiqueta}>¿Es urgente?</Text>
        <View style={styles.fila}>
          <Opcion texto="Normal" activa={prioridad === 'normal'} onPress={() => setPrioridad('normal')} />
          <Opcion texto="Urgente" activa={prioridad === 'urgente'} peligro onPress={() => setPrioridad('urgente')} />
        </View>

        <Text style={styles.etiqueta}>Fotos (opcional)</Text>
        {fotos.length ? (
          <View style={styles.fotos}>
            {fotos.map((f) => (
              <View key={f.url} style={styles.foto}>
                <Image source={{ uri: f.url }} style={styles.imagen} />
                <Pressable hitSlop={8} onPress={() => setFotos((l) => l.filter((x) => x.url !== f.url))}>
                  <Text style={styles.quitar}>Quitar</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {subiendo ? <ActivityIndicator color={colors.accent} style={{ marginBottom: spacing.sm }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {fotos.length < MAXIMO_FOTOS && !subiendo ? <GhostButton title="+ Agregar foto" onPress={tomarFoto} /> : null}
        <View style={{ height: spacing.lg }} />
      </ScrollView>

      <View style={{ paddingTop: spacing.md }}>
        {!categoria || !descripcion.trim() ? (
          <Text style={styles.falta}>Elige el tipo de problema y cuéntanos qué pasa.</Text>
        ) : null}
        <PrimaryButton title="Enviar" disabled={!categoria || !descripcion.trim() || subiendo} onPress={enviar} />
      </View>
    </Screen>
  );
}

function Opcion({ texto, activa, peligro, onPress }: { texto: string; activa: boolean; peligro?: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.opcion, activa && (peligro ? styles.opcionPeligro : styles.opcionActiva)]}
      onPress={onPress}
    >
      <Text style={[styles.opcionTexto, activa && styles.opcionTextoActivo]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  etiqueta: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: spacing.lg, marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 40, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.bgElevated },
  chipActivo: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTexto: { fontSize: 14.5, color: colors.ink, fontWeight: '600' },
  chipTextoActivo: { color: colors.accentInk },
  descripcion: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: spacing.md, minHeight: 100, fontSize: 16, color: colors.ink, backgroundColor: colors.bgElevated, textAlignVertical: 'top' },
  fila: { flexDirection: 'row', gap: spacing.sm },
  opcion: { flex: 1, minHeight: 44, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated },
  opcionActiva: { backgroundColor: colors.accent, borderColor: colors.accent },
  opcionPeligro: { backgroundColor: colors.danger, borderColor: colors.danger },
  opcionTexto: { fontSize: 15, fontWeight: '700', color: colors.inkSoft },
  opcionTextoActivo: { color: colors.accentInk },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  foto: { width: 110, gap: 4 },
  imagen: { width: 110, height: 82, borderRadius: radius.sm, backgroundColor: colors.border },
  quitar: { color: colors.danger, fontWeight: '600', fontSize: 13.5 },
  error: { color: colors.danger, fontSize: 14, marginBottom: spacing.sm },
  falta: { fontSize: 14, color: colors.inkSoft, textAlign: 'center', marginBottom: spacing.sm },
});
