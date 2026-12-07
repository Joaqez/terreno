import { NavigationProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { avisar } from '../lib/avisos';
import { enReporteTienda } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

export type PasoReporte = 'ReporteStock' | 'ReporteExhibidor' | 'ReporteFotos' | 'ReporteEnviar';

export const PASOS_REPORTE: PasoReporte[] = ['ReporteStock', 'ReporteExhibidor', 'ReporteFotos', 'ReporteEnviar'];

/** Pasos del reporte de tienda; "Exhibidor" se salta si no hay preguntas para tiendas. */
export function pasosReporte(hayPreguntas: boolean): PasoReporte[] {
  return PASOS_REPORTE.filter((p) => p !== 'ReporteExhibidor' || hayPreguntas);
}

/** Paso siguiente al actual (para el botón "Continuar" de cada pantalla). */
export function siguientePaso(actual: PasoReporte, hayPreguntas: boolean): PasoReporte {
  const pasos = pasosReporte(hayPreguntas);
  return pasos[pasos.indexOf(actual) + 1] ?? 'ReporteEnviar';
}

/** "Reporte de tienda · Paso X de N" en la barra de arriba (mismo estilo que la visita). */
export function ProgresoReporte() {
  const route = useRoute();
  const preguntas = useTerrenoStore((s) => s.preguntasMantencion);
  const pasos = pasosReporte(preguntas.some(enReporteTienda));
  const actual = pasos.indexOf(route.name as PasoReporte);
  return (
    <View style={styles.contenedor}>
      <Text style={styles.titulo}>Reporte de tienda</Text>
      {actual >= 0 ? (
        <View style={styles.fila}>
          <View style={styles.segmentos}>
            {pasos.map((p, i) => (
              <View key={p} style={[styles.segmento, i <= actual && styles.segmentoHecho]} />
            ))}
          </View>
          <Text style={styles.texto}>
            Paso {actual + 1} de {pasos.length}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** "Cancelar" arriba a la derecha: confirma, bota el borrador y vuelve al inicio. */
export function CancelarReporte() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const descartar = useTerrenoStore((s) => s.descartarBorradorReporte);
  const [confirmando, setConfirmando] = useState(false);

  return (
    <>
      <Pressable onPress={() => setConfirmando(true)} style={styles.boton} hitSlop={8}>
        <Text style={styles.botonTexto}>Cancelar</Text>
      </Pressable>
      <Modal visible={confirmando} transparent animationType="fade" onRequestClose={() => setConfirmando(false)}>
        <View style={styles.overlay}>
          <View style={styles.caja}>
            <Text style={styles.cajaTitulo}>¿Cancelar este reporte?</Text>
            <Text style={styles.cajaTexto}>Se pierde lo que llevas contado. No se envía nada.</Text>
            <Pressable
              style={styles.peligro}
              onPress={() => {
                setConfirmando(false);
                descartar();
                navigation.navigate('Home');
                avisar('Reporte cancelado, no se envió nada');
              }}
            >
              <Text style={styles.peligroTexto}>Sí, cancelar reporte</Text>
            </Pressable>
            <Pressable style={styles.seguir} onPress={() => setConfirmando(false)}>
              <Text style={styles.seguirTexto}>Seguir con el reporte</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  contenedor: { alignItems: 'center', maxWidth: 230 },
  titulo: { fontSize: 15, fontWeight: '700', color: colors.ink },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 4 },
  segmentos: { flexDirection: 'row', gap: 3 },
  segmento: { width: 14, height: 5, borderRadius: 3, backgroundColor: colors.border },
  segmentoHecho: { backgroundColor: colors.accent },
  texto: { fontSize: 12.5, color: colors.inkSoft, fontWeight: '600' },
  boton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm },
  botonTexto: { color: colors.danger, fontWeight: '600', fontSize: 15.5 },
  overlay: { flex: 1, backgroundColor: 'rgba(15,25,22,0.42)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  caja: { backgroundColor: colors.bgElevated, borderRadius: radius.lg, padding: spacing.xl, width: '100%', maxWidth: 380 },
  cajaTitulo: { fontSize: 18, fontWeight: '700', color: colors.ink, marginBottom: spacing.sm },
  cajaTexto: { fontSize: 15, color: colors.inkSoft, lineHeight: 21, marginBottom: spacing.lg },
  peligro: { backgroundColor: colors.danger, borderRadius: radius.sm, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  peligroTexto: { color: colors.accentInk, fontWeight: '700', fontSize: 16 },
  seguir: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  seguirTexto: { color: colors.ink, fontWeight: '600', fontSize: 16 },
});
