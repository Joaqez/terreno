import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Field, PrimaryButton, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { avisar } from '../lib/avisos';
import { nombreVisible, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminVendedorDetalle'>;

export default function AdminVendedorDetalleScreen({ navigation, route }: Props) {
  const { vendedorId } = route.params;
  const { vendedoresDisponibles, tiendas, actualizarVendedor, actualizarTienda } = useTerrenoStore();
  const vendedor = vendedoresDisponibles.find((v) => v.id === vendedorId);
  // Lista de tiendas del vendedor (2026-11-30): "Quitar" la deja sin asignar
  // (no borra la tienda). Con la ruta en vivo, le desaparece de la ruta al
  // instante si todavía no la visitó hoy.
  const tiendasAsignadas = tiendas
    .filter((t) => t.vendedorAsignadoId === vendedorId)
    .sort((a, b) => Number(b.esMinima) - Number(a.esMinima) || a.nombre.localeCompare(b.nombre));
  const [quitandoId, setQuitandoId] = useState<string | null>(null);
  const [minimoTexto, setMinimoTexto] = useState(String(vendedor?.minimoDiario ?? 0));
  const [nombreTexto, setNombreTexto] = useState(vendedor?.nombre.includes('@') ? '' : (vendedor?.nombre ?? ''));

  if (!vendedor) {
    return (
      <Screen>
        <Title>Vendedor no encontrado</Title>
      </Screen>
    );
  }

  function guardarMinimo() {
    const numero = parseInt(minimoTexto, 10);
    const minimo = isNaN(numero) ? 0 : Math.max(numero, 0);
    if (minimo === vendedor!.minimoDiario) return;
    actualizarVendedor(vendedorId, { minimoDiario: minimo });
    avisar('Meta guardada');
  }

  function guardarNombre() {
    const nombre = nombreTexto.trim();
    if (!nombre || nombre === vendedor!.nombre) return;
    actualizarVendedor(vendedorId, { nombre });
    avisar('Nombre guardado');
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Title>{nombreVisible(vendedor)}</Title>
      <Subtitle>{vendedor.email}</Subtitle>

      {/* Algunas cuentas tienen el correo como nombre; aquí se corrige. */}
      <Field
        label="Nombre"
        placeholder="Ej: Benjamín"
        value={nombreTexto}
        onChangeText={setNombreTexto}
        onBlur={guardarNombre}
        onSubmitEditing={guardarNombre}
        hint={vendedor.nombre.includes('@') ? 'Esta cuenta todavía no tiene nombre: se muestra la parte del correo.' : undefined}
      />

      <Text style={styles.etiqueta}>Rol</Text>
      <View style={styles.filaBotones}>
        <Pressable
          style={[styles.pill, vendedor.rol === 'vendedor' && styles.pillActiva]}
          onPress={() => {
            actualizarVendedor(vendedorId, { rol: 'vendedor' });
            avisar('Rol: vendedor');
          }}
        >
          <Text style={[styles.pillTexto, vendedor.rol === 'vendedor' && styles.pillTextoActivo]}>Vendedor</Text>
        </Pressable>
        <Pressable
          style={[styles.pill, vendedor.rol === 'supervisor' && styles.pillActiva]}
          onPress={() => {
            actualizarVendedor(vendedorId, { rol: 'supervisor' });
            avisar('Rol: supervisor');
          }}
        >
          <Text style={[styles.pillTexto, vendedor.rol === 'supervisor' && styles.pillTextoActivo]}>Supervisor</Text>
        </Pressable>
      </View>

      <Text style={styles.etiqueta}>Meta de tiendas mínimas por día</Text>
      <Field
        label="Meta diaria"
        placeholder="0 = sin fijar (usa el total asignado)"
        keyboardType="numeric"
        value={minimoTexto}
        onChangeText={setMinimoTexto}
        onBlur={guardarMinimo}
        hint="0 significa que la meta será el total de tiendas asignadas."
      />
      <PrimaryButton title="Guardar meta" onPress={guardarMinimo} />

      <Text style={styles.etiqueta}>Tiendas asignadas ({tiendasAsignadas.length})</Text>
      <Text style={styles.info}>Para asignarle una tienda, búscala en "Administración de tiendas".</Text>
      {tiendasAsignadas.length === 0 ? (
        <Text style={[styles.info, styles.vacio]}>No tiene tiendas asignadas.</Text>
      ) : (
        <View style={styles.lista}>
          {tiendasAsignadas.map((t, i) => (
            <View key={t.id} style={[styles.fila, i > 0 && styles.filaBorde]}>
              <Pressable
                style={styles.filaTexto}
                onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: t.id })}
              >
                <Text style={styles.tiendaNombre}>{t.nombre}</Text>
                <Text style={styles.tiendaComuna}>
                  {t.comuna}
                  {t.esMinima ? '' : ' · región'}
                </Text>
              </Pressable>
              {quitandoId === t.id ? (
                <View style={styles.confirmar}>
                  <TextLink
                    title="Sí, quitar"
                    tone="danger"
                    onPress={() => {
                      actualizarTienda(t.id, { vendedorAsignadoId: '' });
                      setQuitandoId(null);
                      avisar(`${t.nombre} quedó sin asignar`);
                    }}
                  />
                  <TextLink title="No" onPress={() => setQuitandoId(null)} />
                </View>
              ) : (
                <TextLink title="Quitar" tone="danger" onPress={() => setQuitandoId(t.id)} />
              )}
            </View>
          ))}
        </View>
      )}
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
  filaBotones: { flexDirection: 'row', gap: spacing.sm },
  pill: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingVertical: 12, alignItems: 'center' },
  pillActiva: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillTexto: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  pillTextoActivo: { color: colors.accentInk },
  info: { fontSize: 14.5, color: colors.ink },
  vacio: { marginTop: spacing.sm, color: colors.inkFaint },
  lista: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
  },
  fila: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, minHeight: 56, gap: spacing.sm },
  filaBorde: { borderTopWidth: 1, borderTopColor: colors.border },
  filaTexto: { flex: 1, paddingVertical: spacing.sm },
  tiendaNombre: { fontSize: 15, fontWeight: '600', color: colors.ink },
  tiendaComuna: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  confirmar: { flexDirection: 'row', gap: spacing.md },
});
