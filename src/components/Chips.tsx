import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { colors, spacing } from '../theme';

/** Fila de opciones (filtros del panel): [valor, texto]. Se desplaza si no cabe. */
export default function Chips({
  opciones,
  valor,
  onCambiar,
}: {
  opciones: [string, string][];
  valor: string;
  onCambiar: (v: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {opciones.map(([v, texto]) => (
        <Pressable key={v} style={[styles.chip, valor === v && styles.chipActivo]} onPress={() => onCambiar(v)}>
          <Text style={[styles.chipTexto, valor === v && styles.chipTextoActivo]}>{texto}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    justifyContent: 'center',
    backgroundColor: colors.bgElevated,
  },
  chipActivo: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTexto: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  chipTextoActivo: { color: colors.accentInk },
});
