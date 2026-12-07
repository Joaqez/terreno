import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Screen, Subtitle, Title } from '../components/ui';
import { estadoLinea } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { ReporteTienda } from '../types';
import { TEXTO_ESTADO_REPORTE, TONO_ESTADO_REPORTE } from './MisReportesScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminReportes'>;

/**
 * Reportes de las personas de tienda (E3, 2026-12-07). "Por revisar" (en
 * vivo, los más antiguos primero) y "Todos" (últimos 500). Los de tiendas
 * de prueba se muestran igual (durante el piloto son los únicos).
 */
export default function AdminReportesScreen({ navigation }: Props) {
  const { reportesPorRevisar, reportesAdmin, cargarReportesAdmin, cargandoReportesAdmin, tiendas, vendedor } = useTerrenoStore();
  // Un vendedor (no supervisor) ve solo los reportes de sus tiendas, sin aprobar (2026-12-07).
  const esSupervisor = vendedor.rol === 'supervisor';
  const [vista, setVista] = useState<'revisar' | 'todos'>(esSupervisor ? 'revisar' : 'todos');
  const misTiendas = new Set(tiendas.filter((t) => t.vendedorAsignadoId === vendedor.id).map((t) => t.id));

  useEffect(() => {
    cargarReportesAdmin();
  }, [cargarReportesAdmin]);

  const lista = esSupervisor ? (vista === 'revisar' ? reportesPorRevisar : reportesAdmin) : reportesAdmin.filter((r) => misTiendas.has(r.tiendaId));
  const nombreTienda = (id: string) => tiendas.find((t) => t.id === id)?.nombre ?? id;

  return (
    <Screen>
      <Title>{esSupervisor ? 'Reportes de tiendas' : 'Reportes de mis tiendas'}</Title>
      <Subtitle>
        {esSupervisor
          ? 'Lo que informan las personas de las tiendas. Solo los supervisores los aprueban.'
          : 'Stock y estado del exhibidor que informan las personas de tus tiendas. Úsalo antes de visitarlas.'}
      </Subtitle>

      {esSupervisor ? (
      <View style={styles.tabs}>
        <Tab texto={`Por revisar (${reportesPorRevisar.length})`} activa={vista === 'revisar'} onPress={() => setVista('revisar')} />
        <Tab texto="Todos" activa={vista === 'todos'} onPress={() => setVista('todos')} />
      </View>
      ) : null}

      {vista === 'todos' && cargandoReportesAdmin && !reportesAdmin.length ? <ActivityIndicator color={colors.accent} /> : null}

      <FlatList
        data={lista}
        keyExtractor={(r) => r.id}
        ListEmptyComponent={
          <Text style={styles.vacio}>{vista === 'revisar' ? 'No hay reportes por revisar.' : 'Todavía no hay reportes.'}</Text>
        }
        renderItem={({ item }) => (
          <FilaReporte
            reporte={item}
            tienda={nombreTienda(item.tiendaId)}
            onPress={() => navigation.navigate('AdminReporteDetalle', { reporteId: item.id })}
          />
        )}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </Screen>
  );
}

export function FilaReporte({ reporte: r, tienda, onPress }: { reporte: ReporteTienda; tienda: string; onPress: () => void }) {
  const quiebres = r.stock.filter((l) => estadoLinea(l, r.bodegaRevisada) === 'quiebre').length;
  const problemas = r.exhibicion.filter((i) => i.respuesta === 'no').length;
  const repetidas = r.fotos.filter((f) => f.repetida).length;
  const fecha = new Date(r.enviadoEn).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <Pressable style={({ pressed }) => [styles.fila, pressed && { opacity: 0.7 }]} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.tienda}>{tienda}</Text>
        <Text style={styles.detalle}>
          {fecha} · por {r.autorNombre}
          {r.version > 1 ? ` · corrección ${r.version - 1}` : ''}
        </Text>
        <Text style={styles.detalle}>
          {quiebres} {quiebres === 1 ? 'quiebre' : 'quiebres'}
          {problemas ? ` · ${problemas} ${problemas === 1 ? 'problema' : 'problemas'} del exhibidor` : ''}
          {repetidas ? ` · ${repetidas} foto${repetidas > 1 ? 's' : ''} repetida${repetidas > 1 ? 's' : ''}` : ''}
        </Text>
      </View>
      <Badge tone={TONO_ESTADO_REPORTE[r.estado]}>{TEXTO_ESTADO_REPORTE[r.estado]}</Badge>
    </Pressable>
  );
}

function Tab({ texto, activa, onPress }: { texto: string; activa: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.tab, activa && styles.tabActiva]} onPress={onPress}>
      <Text style={[styles.tabTexto, activa && styles.tabTextoActivo]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  tab: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActiva: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabTexto: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  tabTextoActivo: { color: colors.accentInk },
  vacio: { fontSize: 15, color: colors.inkFaint, marginTop: spacing.lg },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tienda: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
});
