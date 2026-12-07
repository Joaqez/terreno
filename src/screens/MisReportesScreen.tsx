import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Badge, Screen, Subtitle, Title } from '../components/ui';
import { estadoLinea } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';
import { EstadoReporte } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'MisReportes'>;

export const TEXTO_ESTADO_REPORTE: Record<EstadoReporte, string> = {
  enviado: 'En revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  requiere_correccion: 'Corregir',
};
const TONO: Record<EstadoReporte, 'pending' | 'done' | 'danger' | 'accent'> = {
  enviado: 'pending',
  aprobado: 'done',
  rechazado: 'danger',
  requiere_correccion: 'danger',
};

/** Historial de reportes de la tienda (E2). La revisión y las correcciones llegan en E3. */
export default function MisReportesScreen(_: Props) {
  const reportes = useTerrenoStore((s) => s.reportesTienda);

  return (
    <Screen>
      <Title>Historial de reportes</Title>
      <Subtitle>Los reportes de tu tienda, del más nuevo al más antiguo.</Subtitle>
      <FlatList
        data={reportes}
        keyExtractor={(r) => r.id}
        ListEmptyComponent={<Text style={styles.vacio}>Todavía no hay reportes.</Text>}
        renderItem={({ item: r }) => {
          const quiebres = r.stock.filter((l) => estadoLinea(l, r.bodegaRevisada) === 'quiebre').length;
          const fecha = new Date(r.enviadoEn).toLocaleString('es-CL', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          });
          return (
            <View style={styles.fila}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fecha}>{fecha}</Text>
                <Text style={styles.detalle}>
                  por {r.autorNombre} · {quiebres} {quiebres === 1 ? 'quiebre' : 'quiebres'} · {r.fotos.length}{' '}
                  {r.fotos.length === 1 ? 'foto' : 'fotos'}
                </Text>
              </View>
              <Badge tone={TONO[r.estado]}>{TEXTO_ESTADO_REPORTE[r.estado]}</Badge>
            </View>
          );
        }}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  vacio: { fontSize: 15, color: colors.inkFaint, marginTop: spacing.lg },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  fecha: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
});
