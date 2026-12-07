import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field, PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { calcularAvance } from '../lib/objetivos';
import { semanaISO } from '../lib/reportes';
import { fechaHoyChile, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminObjetivos'>;

/**
 * Objetivos de las tiendas (E4, 2026-12-07): la configuración (la misma
 * para todas, por ahora) y el avance de cada tienda que tiene personas con
 * cuenta. El avance se calcula desde los reportes aprobados.
 */
export default function AdminObjetivosScreen({ navigation }: Props) {
  const { configObjetivo: c, guardarConfigObjetivo, reportesAdmin, cargarReportesAdmin, vendedoresDisponibles, cargarVendedores, tiendas } =
    useTerrenoStore();
  const [requeridos, setRequeridos] = useState(String(c.reportesRequeridos));
  const [maximo, setMaximo] = useState(String(c.maxPorSemana));
  const [separacion, setSeparacion] = useState(String(c.separacionMinimaDias));
  const [desde, setDesde] = useState(c.desde);
  const [reconocimiento, setReconocimiento] = useState(c.reconocimiento);

  useEffect(() => {
    cargarReportesAdmin();
    cargarVendedores();
  }, [cargarReportesAdmin, cargarVendedores]);

  const numero = (t: string, minimo: number) => Math.max(minimo, parseInt(t, 10) || 0);
  const fechaValida = desde === '' || /^\d{4}-\d{2}-\d{2}$/.test(desde);

  function guardar() {
    guardarConfigObjetivo({
      reportesRequeridos: numero(requeridos, 1),
      maxPorSemana: numero(maximo, 1),
      separacionMinimaDias: numero(separacion, 0),
      desde: desde.trim(),
      reconocimiento: reconocimiento.trim() || 'Tienda al día',
    });
    avisar('Objetivo guardado');
  }

  // Tiendas con personas de tienda con cuenta (las que participan).
  const semana = semanaISO(fechaHoyChile());
  const idsTiendas = [...new Set(vendedoresDisponibles.filter((v) => v.rol === 'externo' && v.tiendaId).map((v) => v.tiendaId!))];
  const filas = idsTiendas
    .map((id) => ({
      tienda: tiendas.find((t) => t.id === id),
      id,
      avance: calcularAvance(reportesAdmin.filter((r) => r.tiendaId === id), c, semana),
    }))
    .sort((a, b) => (a.tienda?.nombre ?? a.id).localeCompare(b.tienda?.nombre ?? b.id));

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Title>Objetivos de las tiendas</Title>
        <Subtitle>
          Por tienda: suman los reportes aprobados de todas sus personas. Recompensas materiales desactivadas (requieren
          revisión legal y autorización de las cadenas).
        </Subtitle>

        <Text style={styles.etiqueta}>Configuración</Text>
        <Field label="Reportes aprobados por ciclo" keyboardType="numeric" value={requeridos} onChangeText={setRequeridos} />
        <Field label="Máximo que cuenta por semana" keyboardType="numeric" value={maximo} onChangeText={setMaximo} hint="Semana de lunes a domingo, hora de Chile." />
        <Field
          label="Días mínimos entre reportes que cuentan"
          keyboardType="numeric"
          value={separacion}
          onChangeText={setSeparacion}
          hint="0 = sin mínimo."
        />
        <Field
          label="Cuentan los reportes desde (AAAA-MM-DD)"
          placeholder="Vacío = todos"
          value={desde}
          onChangeText={setDesde}
          hint={fechaValida ? 'Para empezar a contar desde una fecha (ej. el inicio del piloto).' : 'Formato: 2026-12-01'}
        />
        <Field
          label="Reconocimiento al completar un ciclo"
          value={reconocimiento}
          onChangeText={setReconocimiento}
          hint="Es un reconocimiento dentro de la app (insignia), no un premio."
        />
        <PrimaryButton title="Guardar objetivo" disabled={!fechaValida} onPress={guardar} />

        <Text style={styles.etiqueta}>Avance por tienda ({filas.length})</Text>
        {filas.length === 0 ? <Text style={styles.vacio}>Ninguna tienda tiene personas con cuenta todavía.</Text> : null}
        {filas.map(({ tienda, id, avance }) => (
          <Pressable key={id} style={styles.fila} onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: id })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.nombre}>{tienda?.nombre ?? id}</Text>
              <Text style={styles.detalle}>
                Esta semana {avance.estaSemana} de {avance.maxPorSemana}
                {avance.pendientes ? ` · ${avance.pendientes} por revisar` : ''}
                {avance.ciclos.length ? ` · ${avance.ciclos.length} ciclo${avance.ciclos.length > 1 ? 's' : ''} completo${avance.ciclos.length > 1 ? 's' : ''}` : ''}
              </Text>
              <View style={styles.barra}>
                <View style={[styles.relleno, { width: `${(avance.contados / avance.requeridos) * 100}%` }]} />
              </View>
            </View>
            <Text style={styles.cuenta}>
              {avance.contados}/{avance.requeridos}
            </Text>
          </Pressable>
        ))}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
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
  vacio: { fontSize: 14.5, color: colors.inkFaint },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  nombre: { fontSize: 15.5, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  barra: { height: 6, borderRadius: 3, backgroundColor: colors.accentSoft, marginTop: 6, overflow: 'hidden' },
  relleno: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  cuenta: { fontSize: 17, fontWeight: '700', color: colors.accent, minWidth: 44, textAlign: 'right' },
});
