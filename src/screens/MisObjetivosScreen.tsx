import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import TarjetaObjetivo from '../components/TarjetaObjetivo';
import { Screen, Subtitle, TextLink, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { descargarCertificado, fechaLarga } from '../lib/certificado';
import { calcularAvance } from '../lib/objetivos';
import { semanaISO } from '../lib/reportes';
import { fechaHoyChile, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'MisObjetivos'>;

/**
 * Objetivo de la tienda para la persona de tienda (E4, 2026-12-07): su
 * avance, cómo se cuenta y los ciclos completados con su reconocimiento.
 */
export default function MisObjetivosScreen(_: Props) {
  const { reportesTienda, configObjetivo: c } = useTerrenoStore();
  const avance = calcularAvance(reportesTienda, c, semanaISO(fechaHoyChile()));
  const tienda = useTerrenoStore((s) => s.tiendas.find((t) => t.id === s.vendedor.tiendaId));
  const [generando, setGenerando] = useState<number | null>(null);

  // Certificado del ciclo (D9): PDF generado en el celular, sin servidor.
  async function descargar(ciclo: number, completadoEn: string) {
    if (generando != null) return;
    setGenerando(ciclo);
    try {
      await descargarCertificado({
        reconocimiento: c.reconocimiento,
        tienda: tienda?.nombre ?? 'Tu tienda',
        ciclo,
        reportesRequeridos: c.reportesRequeridos,
        completadoEn,
      });
    } catch {
      avisar('No se pudo generar el certificado', 'error');
    } finally {
      setGenerando(null);
    }
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Title>Objetivo de la tienda</Title>
        <Subtitle>Suman los reportes aprobados de todas las personas de tu tienda.</Subtitle>

        <TarjetaObjetivo avance={avance} reconocimiento={c.reconocimiento} />

        <Text style={styles.etiqueta}>Cómo se cuenta</Text>
        <View style={styles.tarjeta}>
          <Regla texto={`Completa ${c.reportesRequeridos} reportes aprobados por Brand On para cerrar un ciclo.`} />
          <Regla texto={`Cuentan hasta ${c.maxPorSemana} reportes por semana (de lunes a domingo).`} />
          {c.separacionMinimaDias > 0 ? (
            <Regla texto={`Entre dos reportes que cuentan tiene que haber al menos ${c.separacionMinimaDias} días.`} />
          ) : null}
          <Regla texto="Un reporte cuenta cuando Brand On lo aprueba. Los rechazados no cuentan; una corrección no cuenta como otro reporte." />
          <Regla texto="Puedes enviar más reportes cuando quieras; solo que no suman más de lo indicado." />
        </View>

        <Text style={styles.etiqueta}>Ciclos completados ({avance.ciclos.length})</Text>
        {avance.ciclos.length === 0 ? (
          <Text style={styles.vacio}>Todavía ninguno. ¡Vas por el primero!</Text>
        ) : (
          [...avance.ciclos].reverse().map((ciclo) => (
            <View key={ciclo.numero} style={styles.ciclo}>
              <Ionicons name="ribbon" size={26} color={colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cicloTitulo}>
                  {c.reconocimiento} · ciclo {ciclo.numero}
                </Text>
                <Text style={styles.cicloFecha}>Completado el {fechaLarga(ciclo.completadoEn)}</Text>
                {Platform.OS === 'web' ? (
                  <View style={{ marginTop: spacing.xs, alignSelf: 'flex-start' }}>
                    <TextLink
                      title={generando === ciclo.numero ? 'Generando…' : 'Descargar certificado (PDF)'}
                      onPress={() => descargar(ciclo.numero, ciclo.completadoEn)}
                    />
                  </View>
                ) : null}
              </View>
            </View>
          ))
        )}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

function Regla({ texto }: { texto: string }) {
  return (
    <View style={styles.regla}>
      <Text style={styles.punto}>•</Text>
      <Text style={styles.reglaTexto}>{texto}</Text>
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
  tarjeta: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  regla: { flexDirection: 'row', gap: spacing.sm },
  punto: { fontSize: 15, color: colors.accent, fontWeight: '700' },
  reglaTexto: { flex: 1, fontSize: 14.5, color: colors.ink, lineHeight: 21 },
  vacio: { fontSize: 14.5, color: colors.inkSoft },
  ciclo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cicloTitulo: { fontSize: 15.5, fontWeight: '700', color: colors.ink },
  cicloFecha: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
});
