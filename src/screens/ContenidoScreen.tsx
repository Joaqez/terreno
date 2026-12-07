import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { estadoCuestionario, TEXTO_TIPO } from '../lib/capacitaciones';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Contenido'>;

/**
 * Un contenido de la biblioteca para la persona de tienda (E6): texto, video,
 * archivos y, si tiene, el estado de su cuestionario y el botón para hacerlo.
 */
export default function ContenidoScreen({ navigation, route }: Props) {
  const { capacitaciones, misIntentos } = useTerrenoStore();
  const c = capacitaciones.find((x) => x.id === route.params.contenidoId);
  if (!c) {
    return (
      <Screen>
        <Title>No disponible</Title>
        <Subtitle>Este contenido ya no está publicado.</Subtitle>
      </Screen>
    );
  }
  const estado = c.cuestionario ? estadoCuestionario(c.cuestionario, misIntentos.filter((i) => i.capacitacionId === c.id)) : null;

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Title>{c.titulo}</Title>
        <Subtitle>
          {TEXTO_TIPO[c.tipo]}
          {c.obligatoria ? ' · obligatoria' : ''}
          {c.descripcion ? ` · ${c.descripcion}` : ''}
        </Subtitle>

        {c.videoUrl ? (
          <Pressable style={styles.video} onPress={() => Linking.openURL(c.videoUrl)}>
            <Ionicons name="play-circle" size={36} color={colors.accent} />
            <Text style={styles.videoTexto}>Ver el video</Text>
          </Pressable>
        ) : null}

        {c.cuerpo ? <Text style={styles.cuerpo}>{c.cuerpo}</Text> : null}

        {c.archivos.map((a) =>
          a.tipo === 'imagen' ? (
            <Pressable key={a.url} onPress={() => Linking.openURL(a.url)}>
              <Image source={{ uri: a.url }} style={styles.imagen} resizeMode="contain" />
            </Pressable>
          ) : (
            <Pressable key={a.url} style={styles.archivo} onPress={() => Linking.openURL(a.url)}>
              <Ionicons name="document-attach-outline" size={24} color={colors.accent} />
              <Text style={styles.archivoNombre}>{a.nombre}</Text>
              <Text style={styles.abrir}>Abrir</Text>
            </Pressable>
          )
        )}

        {c.cuestionario && estado ? (
          <View style={styles.cuestionario}>
            <Text style={styles.cuestionarioTitulo}>Cuestionario · {c.cuestionario.preguntas.length} preguntas</Text>
            <Text style={styles.cuestionarioTexto}>
              {estado.aprobado
                ? `Aprobado (mejor resultado: ${estado.mejor}%).`
                : `Para aprobar necesitas ${c.cuestionario.minimoAprobacion}%.${
                    c.cuestionario.maxIntentos ? ` Intentos: ${estado.usados} de ${c.cuestionario.maxIntentos}.` : ''
                  }${estado.usados ? ` Tu mejor resultado: ${estado.mejor}%.` : ''}`}
            </Text>
            {estado.puedeIntentar ? (
              <PrimaryButton
                title={estado.usados ? 'Intentar de nuevo' : 'Hacer el cuestionario'}
                onPress={() => navigation.navigate('Cuestionario', { contenidoId: c.id })}
              />
            ) : !estado.aprobado ? (
              <Text style={styles.sinIntentos}>Ya usaste todos los intentos. Habla con tu ejecutivo Brand On.</Text>
            ) : null}
          </View>
        ) : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  video: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  videoTexto: { fontSize: 16, fontWeight: '700', color: colors.accent },
  cuerpo: { fontSize: 16, color: colors.ink, lineHeight: 24, marginTop: spacing.md },
  imagen: { width: '100%', height: 260, marginTop: spacing.md, borderRadius: radius.sm, backgroundColor: colors.bgElevated },
  archivo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, marginTop: spacing.sm },
  archivoNombre: { flex: 1, fontSize: 15, color: colors.ink, fontWeight: '600' },
  abrir: { fontSize: 14.5, color: colors.accent, fontWeight: '700' },
  cuestionario: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg, marginTop: spacing.lg, gap: spacing.sm },
  cuestionarioTitulo: { fontSize: 16, fontWeight: '700', color: colors.ink },
  cuestionarioTexto: { fontSize: 14.5, color: colors.inkSoft },
  sinIntentos: { fontSize: 14.5, color: colors.danger },
});
