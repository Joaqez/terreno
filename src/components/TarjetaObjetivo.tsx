import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AvanceObjetivo } from '../lib/objetivos';
import { colors, radius, spacing } from '../theme';

/**
 * Avance del objetivo de una tienda (E4, 2026-12-07): "5 de 8", barra,
 * semana actual "1 de 2", pendientes de aprobación, y un aviso de felicitación
 * si acaba de completar un ciclo (en los últimos 7 días).
 */
export default function TarjetaObjetivo({
  avance,
  reconocimiento,
  titulo = 'Mi objetivo actual',
}: {
  avance: AvanceObjetivo;
  reconocimiento: string;
  titulo?: string;
}) {
  const { contados, requeridos, estaSemana, maxPorSemana, pendientes, ciclos } = avance;
  const porcentaje = Math.round((contados / requeridos) * 1000) / 10;
  const ultimoCiclo = ciclos[ciclos.length - 1];
  const recienCompletado = !!ultimoCiclo && contados === 0 && Date.now() - Date.parse(ultimoCiclo.completadoEn) < 7 * 86400000;

  return (
    <View style={styles.tarjeta}>
      {recienCompletado ? (
        <View style={styles.felicitacion}>
          <Ionicons name="ribbon" size={28} color={colors.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.felicitacionTitulo}>¡Objetivo cumplido!</Text>
            <Text style={styles.felicitacionTexto}>
              {reconocimiento} · ciclo {ultimoCiclo.numero}. Ya empezó el siguiente.
            </Text>
          </View>
        </View>
      ) : null}
      <Text style={styles.titulo}>{titulo}</Text>
      <Text style={styles.principal}>
        <Text style={styles.numero}>{contados}</Text> de {requeridos} reportes aprobados
      </Text>
      <View style={styles.barra}>
        <View style={[styles.relleno, { width: `${Math.min(100, (contados / requeridos) * 100)}%` }]} />
      </View>
      <View style={styles.datos}>
        <Dato texto={`${porcentaje.toLocaleString('es-CL')}%`} detalle="avance" />
        <Dato texto={`${estaSemana} de ${maxPorSemana}`} detalle="esta semana" />
        <Dato texto={String(requeridos - contados)} detalle={requeridos - contados === 1 ? 'falta' : 'faltan'} />
      </View>
      {pendientes ? (
        <Text style={styles.nota}>
          {pendientes} {pendientes === 1 ? 'reporte espera' : 'reportes esperan'} aprobación (todavía no suman).
        </Text>
      ) : null}
      {estaSemana >= maxPorSemana ? (
        <Text style={styles.nota}>Esta semana ya cuentan {maxPorSemana}. Puedes enviar más, pero suman desde el lunes.</Text>
      ) : null}
      {ciclos.length ? (
        <Text style={styles.ciclos}>
          <Ionicons name="ribbon-outline" size={14} color={colors.accent} /> {ciclos.length}{' '}
          {ciclos.length === 1 ? 'ciclo completado' : 'ciclos completados'}
        </Text>
      ) : null}
    </View>
  );
}

function Dato({ texto, detalle }: { texto: string; detalle: string }) {
  return (
    <View style={styles.dato}>
      <Text style={styles.datoTexto}>{texto}</Text>
      <Text style={styles.datoDetalle}>{detalle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  felicitacion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  felicitacionTitulo: { fontSize: 16, fontWeight: '800', color: colors.success },
  felicitacionTexto: { fontSize: 14, color: colors.ink, marginTop: 1 },
  titulo: { fontSize: 13, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4 },
  principal: { fontSize: 16, color: colors.ink, marginTop: spacing.xs },
  numero: { fontSize: 26, fontWeight: '800', color: colors.accent },
  barra: { height: 10, borderRadius: 5, backgroundColor: colors.accentSoft, marginTop: spacing.sm, overflow: 'hidden' },
  relleno: { height: '100%', borderRadius: 5, backgroundColor: colors.accent },
  datos: { flexDirection: 'row', marginTop: spacing.md },
  dato: { flex: 1, alignItems: 'center' },
  datoTexto: { fontSize: 17, fontWeight: '700', color: colors.ink },
  datoDetalle: { fontSize: 12.5, color: colors.inkSoft, marginTop: 1 },
  nota: { fontSize: 13.5, color: colors.inkSoft, marginTop: spacing.sm },
  ciclos: { fontSize: 14, color: colors.accent, fontWeight: '600', marginTop: spacing.sm },
});
