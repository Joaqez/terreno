import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Screen, Subtitle, Title } from '../components/ui';
import { estadoCuestionario, TEXTO_TIPO } from '../lib/capacitaciones';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';
import { Contenido, IntentoCuestionario } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Biblioteca'>;

/** Capacitación = tipo capacitación o con cuestionario; el resto va en Manuales. */
export const esCapacitacion = (c: Contenido) => c.tipo === 'capacitacion' || !!c.cuestionario;

/** Pendiente para la persona de tienda: obligatoria y sin aprobar (o sin abrir si no tiene cuestionario). */
export function pendiente(c: Contenido, intentos: IntentoCuestionario[]) {
  if (!c.obligatoria || !c.cuestionario) return false;
  return !estadoCuestionario(c.cuestionario, intentos.filter((i) => i.capacitacionId === c.id)).aprobado;
}

/**
 * Biblioteca de la persona de tienda (E6, 2026-12-07): capacitaciones o
 * manuales publicados para su cadena. Las obligatorias pendientes primero.
 */
export default function BibliotecaScreen({ navigation, route }: Props) {
  const { capacitaciones, misIntentos } = useTerrenoStore();
  const seccion = route.params.seccion;
  const lista = capacitaciones
    .filter((c) => c.estado === 'publicada' && (seccion === 'capacitaciones' ? esCapacitacion(c) : !esCapacitacion(c)))
    .sort(
      (a, b) =>
        Number(pendiente(b, misIntentos)) - Number(pendiente(a, misIntentos)) || (b.aprobadoEn ?? '').localeCompare(a.aprobadoEn ?? '')
    );

  return (
    <Screen>
      <Title>{seccion === 'capacitaciones' ? 'Capacitaciones' : 'Manuales y fichas'}</Title>
      <Subtitle>
        {seccion === 'capacitaciones'
          ? 'Cursos cortos sobre uso seguro, almacenamiento y mantenimiento.'
          : 'Documentos de los productos y del exhibidor.'}
      </Subtitle>
      <FlatList
        data={lista}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={<Text style={styles.vacio}>Todavía no hay nada publicado aquí.</Text>}
        renderItem={({ item: c }) => {
          const estado = c.cuestionario
            ? estadoCuestionario(c.cuestionario, misIntentos.filter((i) => i.capacitacionId === c.id))
            : null;
          return (
            <Pressable
              style={({ pressed }) => [styles.fila, pressed && { opacity: 0.7 }]}
              onPress={() => navigation.navigate('Contenido', { contenidoId: c.id })}
            >
              <Ionicons
                name={estado?.aprobado ? 'checkmark-circle' : c.cuestionario ? 'school-outline' : 'document-text-outline'}
                size={26}
                color={estado?.aprobado ? colors.success : colors.accent}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.titulo}>{c.titulo}</Text>
                <Text style={styles.detalle} numberOfLines={2}>
                  {TEXTO_TIPO[c.tipo]}
                  {c.descripcion ? ` · ${c.descripcion}` : ''}
                </Text>
              </View>
              {pendiente(c, misIntentos) ? <Badge tone="danger">Pendiente</Badge> : estado?.aprobado ? <Badge tone="done">Aprobada</Badge> : null}
            </Pressable>
          );
        }}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  vacio: { fontSize: 15, color: colors.inkFaint, marginTop: spacing.lg },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  titulo: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
});
