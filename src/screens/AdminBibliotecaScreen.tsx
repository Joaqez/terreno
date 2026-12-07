import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { TEXTO_ESTADO_CONTENIDO, TEXTO_TIPO } from '../lib/capacitaciones';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';
import { Contenido } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminBiblioteca'>;

const ORDEN: Contenido['estado'][] = ['en_revision', 'borrador', 'publicada', 'despublicada'];
const TONO = { en_revision: 'danger', borrador: 'neutral', publicada: 'done', despublicada: 'neutral' } as const;

/**
 * Biblioteca y capacitaciones (E6, 2026-12-07): lo que ven las personas de
 * tienda. "Por aprobar" primero: lo publica un supervisor distinto de quien
 * lo editó por última vez.
 */
export default function AdminBibliotecaScreen({ navigation }: Props) {
  const { capacitaciones, vendedor } = useTerrenoStore();
  const porAprobar = capacitaciones.filter((c) => c.estado === 'en_revision' && c.editadoPorId !== vendedor.id).length;

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Title>Biblioteca y capacitaciones</Title>
        <Subtitle>
          Manuales, fichas y capacitaciones para las personas de tienda. Lo que crea un supervisor lo publica otro.
          {porAprobar ? ` Tienes ${porAprobar} por aprobar.` : ''}
        </Subtitle>
        <PrimaryButton title="Nuevo contenido" onPress={() => navigation.navigate('AdminContenido', {})} />

        {ORDEN.map((estado) => {
          const lista = capacitaciones
            .filter((c) => c.estado === estado)
            .sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn));
          if (!lista.length) return null;
          return (
            <View key={estado}>
              <Text style={styles.etiqueta}>
                {TEXTO_ESTADO_CONTENIDO[estado]} ({lista.length})
              </Text>
              {lista.map((c) => (
                <Pressable
                  key={c.id}
                  style={({ pressed }) => [styles.fila, pressed && { opacity: 0.7 }]}
                  onPress={() => navigation.navigate('AdminContenido', { contenidoId: c.id })}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.titulo}>{c.titulo || '(sin título)'}</Text>
                    <Text style={styles.detalle}>
                      {TEXTO_TIPO[c.tipo]}
                      {c.cuestionario ? ` · cuestionario de ${c.cuestionario.preguntas.length}` : ''}
                      {c.obligatoria ? ' · obligatoria' : ''} · {c.cadenas.includes('todas') ? 'todas las cadenas' : c.cadenas.join(', ')}
                    </Text>
                    <Text style={styles.detalle}>
                      {c.estado === 'en_revision'
                        ? c.editadoPorId === vendedor.id
                          ? 'Esperando que otro supervisor la apruebe'
                          : `Editada por ${c.editadoPorNombre}: te toca revisarla`
                        : `Editada por ${c.editadoPorNombre}`}
                    </Text>
                  </View>
                  <Badge tone={TONO[c.estado]}>{TEXTO_ESTADO_CONTENIDO[c.estado]}</Badge>
                </Pressable>
              ))}
            </View>
          );
        })}
        {!capacitaciones.length ? <Text style={styles.vacio}>Todavía no hay contenido.</Text> : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  etiqueta: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: spacing.lg, marginBottom: spacing.xs },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  titulo: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  vacio: { fontSize: 15, color: colors.inkFaint, marginTop: spacing.lg },
});
