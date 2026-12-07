import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { siguientePaso } from '../components/BarraReporte';
import CuadroFoto from '../components/CuadroFoto';
import { GhostButton, PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { takePhoto } from '../lib/camera';
import { enReporteTienda, huellaArchivo } from '../lib/reportes';
import { subirFoto } from '../lib/storage';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ReporteFotos'>;

const MAXIMO_FOTOS = 5;

/**
 * Paso 3 del reporte de tienda (E2): fotos del exhibidor, al menos una y
 * hasta 5. Cada foto se sube apenas se toma (en web la foto local deja de
 * existir si se recarga la página). Se calcula su huella: la misma foto dos
 * veces en este reporte no se acepta, y si ya estaba en un reporte anterior
 * de la tienda queda marcada "repetida" para quien revisa (no se bloquea).
 */
export default function ReporteFotosScreen({ navigation }: Props) {
  const { borradorReporte: b, vendedor, preguntasMantencion } = useTerrenoStore();
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!b) return null;

  async function tomar() {
    const uri = await takePhoto();
    if (!uri) return;
    setError(null);
    setSubiendo(true);
    try {
      const huella = await huellaArchivo(uri);
      const actual = useTerrenoStore.getState().borradorReporte;
      if (!actual) return;
      if (huella && actual.fotos.some((f) => f.huella === huella)) {
        setError('Esa foto ya está en este reporte. Toma una nueva.');
        return;
      }
      const repetida =
        !!huella &&
        useTerrenoStore
          .getState()
          // El mismo reporte no cuenta (al corregir, sus fotos ya están en él).
          .reportesTienda.some((r) => r.id !== actual.id && r.fotos.some((f) => f.huella === huella));
      const url = await subirFoto(uri, `reportes/${vendedor.id}/${actual.id}/${Date.now()}.jpg`);
      const despues = useTerrenoStore.getState().borradorReporte;
      if (!despues) return;
      useTerrenoStore.getState().actualizarBorradorReporte({
        fotos: [...despues.fotos, { url, huella, tomadaEn: new Date().toISOString(), ...(repetida ? { repetida: true } : {}) }],
      });
      if (repetida) avisar('Esa foto ya se usó en un reporte anterior', 'error');
    } catch (err) {
      const codigo = (err as { code?: string })?.code;
      setError(`No se pudo subir la foto. Revisa tu conexión e intenta de nuevo.${codigo ? ` (código: ${codigo})` : ''}`);
    } finally {
      setSubiendo(false);
    }
  }

  function quitar(url: string) {
    useTerrenoStore.getState().actualizarBorradorReporte({ fotos: b!.fotos.filter((f) => f.url !== url) });
  }

  return (
    <Screen>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <Title>Fotos del exhibidor</Title>
        <Subtitle>Al menos una foto de todo el exhibidor, de frente. Evita que salgan clientes u otras personas.</Subtitle>

        {b.fotos.length === 0 ? (
          <CuadroFoto fotoUri={null} subiendo={subiendo} onPress={tomar} ayuda="Todo el exhibidor, de frente" />
        ) : (
          <View style={styles.grilla}>
            {b.fotos.map((f, i) => (
              <View key={f.url} style={styles.foto}>
                <Image source={{ uri: f.url }} style={styles.imagen} />
                <View style={styles.fotoPie}>
                  <Text style={styles.fotoNumero}>
                    Foto {i + 1}
                    {f.repetida ? ' · repetida' : ''}
                  </Text>
                  <Pressable hitSlop={8} onPress={() => quitar(f.url)}>
                    <Text style={styles.quitar}>Quitar</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {subiendo ? (
          <View style={styles.subiendo}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.subiendoTexto}>Subiendo foto…</Text>
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {b.fotos.length > 0 && b.fotos.length < MAXIMO_FOTOS && !subiendo ? (
          <GhostButton title="+ Agregar otra foto" onPress={tomar} />
        ) : null}
        <View style={{ height: spacing.lg }} />
      </ScrollView>

      <View style={styles.pie}>
        <PrimaryButton
          title="Continuar"
          disabled={b.fotos.length === 0 || subiendo}
          onPress={() => navigation.navigate(siguientePaso('ReporteFotos', preguntasMantencion.some(enReporteTienda)))}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  foto: {
    flexBasis: '48%',
    flexGrow: 1,
    maxWidth: 260,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  imagen: { width: '100%', aspectRatio: 4 / 3 },
  fotoPie: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.sm },
  fotoNumero: { fontSize: 13.5, color: colors.inkSoft, fontWeight: '600' },
  quitar: { color: colors.danger, fontWeight: '600', fontSize: 14 },
  subiendo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  subiendoTexto: { fontSize: 14.5, color: colors.inkSoft },
  error: { color: colors.danger, fontSize: 14.5, marginBottom: spacing.md },
  pie: { paddingTop: spacing.md },
});
