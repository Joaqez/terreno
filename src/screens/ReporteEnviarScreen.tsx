import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { estadoLinea, nombresCortos, totalLinea } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ReporteEnviar'>;

/**
 * Último paso del reporte de tienda (E2): observaciones libres y un resumen
 * de lo que se va a enviar (quiebres, qué reponer de bodega, problemas del
 * exhibidor, fotos) antes de "Enviar reporte".
 */
export default function ReporteEnviarScreen({ navigation }: Props) {
  const { borradorReporte: b, actualizarBorradorReporte, enviarReporte, productos } = useTerrenoStore();
  const nombres = useMemo(() => nombresCortos(productos), [productos]);
  if (!b) return null;

  const porId = Object.fromEntries(productos.map((p) => [p.id, p]));
  const nombre = (id: string, respaldo: string) => nombres[id] ?? respaldo;
  const conEstado = b.stock.map((l) => ({ l, estado: estadoLinea(l, b.bodegaRevisada, porId[l.productoId]) }));
  const quiebres = conEstado.filter((x) => x.estado === 'quiebre');
  const reponer = conEstado.filter((x) => x.estado === 'reponer');
  const bajos = conEstado.filter((x) => x.estado === 'bajo');
  const unidades = b.stock.reduce((s, l) => s + (totalLinea(l, b.bodegaRevisada) ?? 0), 0);
  const problemas = b.exhibicion.filter((i) => i.respuesta === 'no');
  const repetidas = b.fotos.filter((f) => f.repetida).length;
  const lista = (xs: typeof conEstado) => xs.map((x) => nombre(x.l.productoId, x.l.nombre)).join(', ');

  function enviar() {
    if (enviarReporte()) navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'ReporteEnviado' }] });
  }

  return (
    <Screen>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>Revisa y envía</Title>
        <Subtitle>Agrega lo que quieras contar y revisa el resumen.</Subtitle>
        {b.corrigiendo?.revision?.motivo ? (
          <Text style={styles.corrigiendo}>Te pidieron corregir: {b.corrigiendo.revision.motivo}</Text>
        ) : null}

        <Text style={styles.etiqueta}>Observaciones</Text>
        <TextInput
          style={styles.observaciones}
          placeholder="Problemas, productos que faltan, mantención que necesita el exhibidor…"
          placeholderTextColor={colors.inkFaint}
          value={b.observaciones}
          onChangeText={(observaciones) => actualizarBorradorReporte({ observaciones })}
          multiline
        />

        <Text style={styles.etiqueta}>Resumen</Text>
        <View style={styles.tarjeta}>
          <Fila titulo="Stock" texto={`${b.stock.length} sabores · ${unidades} unidades${b.bodegaRevisada ? '' : ' (bodega sin revisar)'}`} />
          <Fila
            titulo="Quiebres"
            texto={quiebres.length ? `${quiebres.length}: ${lista(quiebres)}` : 'Ninguno'}
            tono={quiebres.length ? 'peligro' : undefined}
          />
          {reponer.length ? <Fila titulo="Reponer de bodega" texto={lista(reponer)} tono="alerta" /> : null}
          {bajos.length ? <Fila titulo="Inventario bajo" texto={lista(bajos)} tono="alerta" /> : null}
          {b.exhibicion.length ? (
            <Fila
              titulo="Exhibidor"
              texto={problemas.length ? problemas.map((p) => `${p.pregunta} No: ${p.comentario}`).join('\n') : 'Todo bien'}
              tono={problemas.length ? 'peligro' : undefined}
            />
          ) : null}
          <Fila
            titulo="Fotos"
            texto={`${b.fotos.length}${repetidas ? ` (${repetidas} ya usada${repetidas > 1 ? 's' : ''} en otro reporte)` : ''}`}
            tono={repetidas ? 'alerta' : undefined}
          />
        </View>
        <Text style={styles.nota}>
          Es el inventario que tú informas: Brand On lo revisa, no cambia ningún sistema ni genera pedidos solo.
        </Text>
        <View style={{ height: spacing.lg }} />
      </ScrollView>

      <View style={styles.pie}>
        <PrimaryButton title={b.corrigiendo ? "Reenviar reporte corregido" : "Enviar reporte"} onPress={enviar} />
      </View>
    </Screen>
  );
}

function Fila({ titulo, texto, tono }: { titulo: string; texto: string; tono?: 'peligro' | 'alerta' }) {
  return (
    <View style={styles.fila}>
      <Text style={styles.filaTitulo}>{titulo}</Text>
      <Text style={[styles.filaTexto, tono === 'peligro' && { color: colors.danger }, tono === 'alerta' && { color: colors.amber }]}>
        {texto}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  etiqueta: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.inkSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  observaciones: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.md,
    minHeight: 90,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.bgElevated,
    textAlignVertical: 'top',
  },
  tarjeta: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  fila: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  filaTitulo: { fontSize: 13, fontWeight: '700', color: colors.inkFaint, textTransform: 'uppercase' },
  filaTexto: { fontSize: 15, color: colors.ink, marginTop: 2, lineHeight: 21 },
  corrigiendo: { fontSize: 14.5, color: colors.danger, fontWeight: '600', marginTop: spacing.sm },
  nota: { fontSize: 13.5, color: colors.inkFaint, marginTop: spacing.md },
  pie: { paddingTop: spacing.md },
});
