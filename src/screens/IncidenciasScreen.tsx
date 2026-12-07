import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { EstadoIncidencia, Incidencia } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Incidencias'>;

export const TEXTO_ESTADO_INCIDENCIA: Record<EstadoIncidencia, string> = {
  abierta: 'Abierta',
  en_gestion: 'En gestión',
  resuelta: 'Resuelta',
};
export const TONO_ESTADO_INCIDENCIA: Record<EstadoIncidencia, 'danger' | 'pending' | 'done'> = {
  abierta: 'danger',
  en_gestion: 'pending',
  resuelta: 'done',
};

/**
 * Incidencias (E5, 2026-12-07). Persona de tienda: las de su tienda y
 * "Reportar un problema". Brand On: abiertas / en gestión / resueltas; el
 * vendedor ve las de sus tiendas asignadas y el supervisor todas.
 */
export default function IncidenciasScreen({ navigation }: Props) {
  const { vendedor, incidencias, incidenciasResueltas, cargarIncidenciasResueltas, tiendas } = useTerrenoStore();
  const esExterno = vendedor.rol === 'externo';
  const [vista, setVista] = useState<'activas' | 'resueltas'>('activas');

  useEffect(() => {
    if (!esExterno && vista === 'resueltas') cargarIncidenciasResueltas();
  }, [esExterno, vista, cargarIncidenciasResueltas]);

  // El vendedor ve las de sus tiendas; el supervisor, todas.
  const misTiendas = new Set(tiendas.filter((t) => t.vendedorAsignadoId === vendedor.id).map((t) => t.id));
  const visible = (i: Incidencia) => esExterno || vendedor.rol === 'supervisor' || misTiendas.has(i.tiendaId);
  const lista = (esExterno ? incidencias : vista === 'activas' ? incidencias : incidenciasResueltas).filter(visible);
  // Urgentes y abiertas primero.
  const ordenada = esExterno
    ? lista
    : [...lista].sort(
        (a, b) =>
          Number(b.prioridad === 'urgente') - Number(a.prioridad === 'urgente') ||
          Number(b.estado === 'abierta') - Number(a.estado === 'abierta') ||
          b.actualizadaEn.localeCompare(a.actualizadaEn)
      );
  const nombreTienda = (id: string) => tiendas.find((t) => t.id === id)?.nombre ?? id;

  return (
    <Screen>
      <Title>{esExterno ? 'Problemas reportados' : 'Incidencias de tiendas'}</Title>
      <Subtitle>
        {esExterno
          ? 'Cuéntale a Brand On cualquier problema, cuando quieras.'
          : vendedor.rol === 'supervisor'
            ? 'Problemas que reportan las personas de las tiendas.'
            : 'Problemas que reportan las personas de tus tiendas.'}
      </Subtitle>

      {esExterno ? (
        <View style={{ marginBottom: spacing.md }}>
          <PrimaryButton title="Reportar un problema" onPress={() => navigation.navigate('IncidenciaNueva')} />
        </View>
      ) : (
        <View style={styles.tabs}>
          <Tab texto={`Por atender (${incidencias.filter(visible).length})`} activa={vista === 'activas'} onPress={() => setVista('activas')} />
          <Tab texto="Resueltas" activa={vista === 'resueltas'} onPress={() => setVista('resueltas')} />
        </View>
      )}

      <FlatList
        data={ordenada}
        keyExtractor={(i) => i.id}
        ListEmptyComponent={<Text style={styles.vacio}>{esExterno ? 'No has reportado problemas.' : 'No hay incidencias aquí.'}</Text>}
        renderItem={({ item }) => (
          <FilaIncidencia
            incidencia={item}
            tienda={esExterno ? undefined : nombreTienda(item.tiendaId)}
            esExterno={esExterno}
            onPress={() => navigation.navigate('IncidenciaDetalle', { incidenciaId: item.id })}
          />
        )}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </Screen>
  );
}

export function FilaIncidencia({
  incidencia: i,
  tienda,
  esExterno,
  onPress,
}: {
  incidencia: Incidencia;
  tienda?: string;
  esExterno: boolean;
  onPress: () => void;
}) {
  const fecha = new Date(i.creadaEn).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  // "Te respondieron" para la tienda; "La tienda escribió" para Brand On.
  const novedad =
    i.estado !== 'resuelta' && i.ultimoComentario && i.ultimoComentario.deBrandOn === esExterno
      ? esExterno
        ? 'Te respondieron'
        : 'La tienda escribió'
      : null;
  return (
    <Pressable style={({ pressed }) => [styles.fila, pressed && { opacity: 0.7 }]} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.titulo}>
          {i.categoria}
          {i.prioridad === 'urgente' ? <Text style={styles.urgente}> · URGENTE</Text> : null}
        </Text>
        {tienda ? <Text style={styles.tienda}>{tienda}</Text> : null}
        <Text style={styles.detalle} numberOfLines={1}>
          {fecha} · {i.descripcion}
        </Text>
        {novedad ? <Text style={styles.novedad}>{novedad}</Text> : null}
      </View>
      <Badge tone={TONO_ESTADO_INCIDENCIA[i.estado]}>{TEXTO_ESTADO_INCIDENCIA[i.estado]}</Badge>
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
  tab: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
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
  titulo: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  urgente: { color: colors.danger, fontWeight: '800', fontSize: 13 },
  tienda: { fontSize: 14, color: colors.ink, marginTop: 1 },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  novedad: { fontSize: 13, color: colors.accent, fontWeight: '700', marginTop: 3 },
});
