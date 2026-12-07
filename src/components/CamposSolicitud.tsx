import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DatosSolicitud } from '../lib/cuentas';
import { colors, radius, spacing } from '../theme';
import { Field } from './ui';

/** Nombre + "¿Dónde trabajas?" de una solicitud de acceso. Lo usan "Crear
 * cuenta" (LoginScreen) y la pantalla de cuenta pendiente (CuentaPendiente). */
export default function CamposSolicitud({
  datos,
  onChange,
}: {
  datos: DatosSolicitud;
  onChange: (d: DatosSolicitud) => void;
}) {
  const opcion = (tipo: DatosSolicitud['tipo'], texto: string) => (
    <Pressable
      style={[styles.pill, datos.tipo === tipo && styles.pillActiva]}
      onPress={() => onChange({ ...datos, tipo })}
    >
      <Text style={[styles.pillTexto, datos.tipo === tipo && styles.pillTextoActivo]}>{texto}</Text>
    </Pressable>
  );
  return (
    <>
      <Field
        label="Nombre y apellido"
        placeholder="Ej: Benjamín Pérez"
        autoCapitalize="words"
        value={datos.nombre}
        onChangeText={(nombre) => onChange({ ...datos, nombre })}
      />
      <Text style={styles.etiqueta}>¿Dónde trabajas?</Text>
      <View style={styles.fila}>
        {opcion('brandon', 'En Brand On')}
        {opcion('tienda', 'En una tienda')}
      </View>
      {datos.tipo === 'tienda' ? (
        <Field
          label="¿En qué tienda?"
          placeholder="Ej: Pronto Trapenses (Copec)"
          value={datos.tiendaTexto}
          onChangeText={(tiendaTexto) => onChange({ ...datos, tiendaTexto })}
        />
      ) : null}
    </>
  );
}

/** Lista para enviar: nombre y, si es de una tienda, cuál. */
export function solicitudCompleta(d: DatosSolicitud) {
  return d.nombre.trim().length > 1 && (d.tipo === 'brandon' || d.tiendaTexto.trim().length > 1);
}

const styles = StyleSheet.create({
  etiqueta: { fontSize: 14, fontWeight: '600', color: colors.inkSoft, marginBottom: spacing.sm },
  fila: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  pill: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActiva: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillTexto: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  pillTextoActivo: { color: colors.accentInk },
});
