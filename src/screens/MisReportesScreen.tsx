import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Badge, PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { reintentarPendientes, useColaPendiente } from '../lib/offline';
import { estadoLinea } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { EstadoReporte, ReporteTienda } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'MisReportes'>;

export const TEXTO_ESTADO_REPORTE: Record<EstadoReporte, string> = {
  enviado: 'En revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  requiere_correccion: 'Corregir',
};
export const TONO_ESTADO_REPORTE: Record<EstadoReporte, 'pending' | 'done' | 'danger' | 'accent'> = {
  enviado: 'pending',
  aprobado: 'done',
  rechazado: 'danger',
  requiere_correccion: 'danger',
};

/**
 * Historial de reportes de la tienda (E2). Desde E3 muestra el mensaje del
 * supervisor si lo rechazó o pidió corrección, y "Corregir" reabre el reporte
 * (mismo reporte, no uno nuevo).
 */
export default function MisReportesScreen({ navigation }: Props) {
  const { reportesTienda, corregirReporte, vendedor } = useTerrenoStore();
  const [aviso, setAviso] = useState<string | null>(null);
  const pendientes = useColaPendiente((s) => s.pendientes);
  // Los que siguen en la cola del celular también se muestran (si no, al
  // recargar sin haberse enviado desaparecían del historial).
  const enCola = pendientes
    .filter((p) => p.coleccion === 'reportesTienda' && !reportesTienda.some((r) => r.id === p.docId))
    .map((p) => ({ id: p.docId, ...(p.datos as Omit<ReporteTienda, 'id'>) }))
    .filter((r) => r.estado === 'enviado' && Array.isArray(r.stock));
  const reportes = [...enCola, ...reportesTienda];

  return (
    <Screen>
      <Title>Historial de reportes</Title>
      <Subtitle>Los reportes de tu tienda, del más nuevo al más antiguo.</Subtitle>
      {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}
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
          const puedeCorregir = r.estado === 'requiere_correccion' && r.autorId === vendedor.id;
          return (
            <View style={[styles.fila, r.estado === 'requiere_correccion' && styles.filaCorregir]}>
              <View style={styles.filaArriba}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fecha}>{fecha}</Text>
                  <Text style={styles.detalle}>
                    por {r.autorNombre} · {quiebres} {quiebres === 1 ? 'quiebre' : 'quiebres'} · {r.fotos.length}{' '}
                    {r.fotos.length === 1 ? 'foto' : 'fotos'}
                    {r.version > 1 ? ' · corregido' : ''}
                  </Text>
                </View>
                <Badge tone={TONO_ESTADO_REPORTE[r.estado]}>{TEXTO_ESTADO_REPORTE[r.estado]}</Badge>
              </View>
              {pendientes.some((p) => p.docId === r.id) ? (
                // Sigue en la cola del celular: todavía no llega a Brand On.
                <View style={styles.sinEnviar}>
                  <Text style={styles.sinEnviarTitulo}>Sin enviar todavía</Text>
                  <Text style={styles.sinEnviarTexto}>
                    {pendientes.find((p) => p.docId === r.id)?.error
                      ? `El servidor no lo aceptó. Avisa a tu ejecutivo con este detalle: ${pendientes.find((p) => p.docId === r.id)?.error}`
                      : 'Se envía solo cuando tengas señal.'}
                  </Text>
                  <PrimaryButton title="Reintentar envío" onPress={() => reintentarPendientes()} />
                </View>
              ) : null}
              {(r.estado === 'requiere_correccion' || r.estado === 'rechazado') && r.revision?.motivo ? (
                <Text style={styles.motivo}>
                  {r.estado === 'rechazado' ? 'Motivo: ' : 'Qué corregir: '}
                  {r.revision.motivo}
                </Text>
              ) : null}
              {puedeCorregir ? (
                <PrimaryButton
                  title="Corregir reporte"
                  onPress={() => {
                    if (!corregirReporte(r)) {
                      setAviso('Tienes otro reporte a medias. Termínalo o cancélalo antes de corregir este.');
                      return;
                    }
                    navigation.navigate('ReporteStock');
                  }}
                />
              ) : null}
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
  aviso: { fontSize: 14.5, color: colors.danger, marginBottom: spacing.sm },
  fila: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing.sm },
  filaCorregir: { backgroundColor: colors.dangerSoft, borderRadius: radius.md, paddingHorizontal: spacing.md, borderBottomWidth: 0, marginBottom: spacing.sm },
  filaArriba: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  fecha: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  motivo: { fontSize: 14.5, color: colors.ink },
  sinEnviar: { backgroundColor: colors.amberSoft, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  sinEnviarTitulo: { fontSize: 15, fontWeight: '700', color: colors.amber },
  sinEnviarTexto: { fontSize: 14, color: colors.ink },
});
