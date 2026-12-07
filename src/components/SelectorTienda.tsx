import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTerrenoStore } from '../lib/store';
import { colors, radius, spacing } from '../theme';
import { Tienda } from '../types';

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Panel abajo para elegir UNA tienda (E1, 2026-12-07): al aprobar a una
 * persona de tienda y al cambiarle la tienda. Busca por nombre, comuna o id.
 * Muestra primero las tiendas de prueba (`-prueba`), que es con lo que parte
 * el piloto.
 */
export default function SelectorTienda({
  visible,
  titulo,
  seleccionadaId,
  onElegir,
  onCerrar,
}: {
  visible: boolean;
  titulo: string;
  seleccionadaId?: string;
  onElegir: (tienda: Tienda) => void;
  onCerrar: () => void;
}) {
  const tiendas = useTerrenoStore((s) => s.tiendas);
  const [busqueda, setBusqueda] = useState('');

  const visibles = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    const esPrueba = (t: Tienda) => t.id.endsWith('-prueba');
    return tiendas
      .filter((t) => !t.agregadaPorVendedor)
      .filter((t) => {
        const texto = normalizar(`${t.nombre} ${t.comuna} ${t.id}`);
        return palabras.every((w) => texto.includes(w));
      })
      .sort((a, b) => Number(esPrueba(b)) - Number(esPrueba(a)) || a.nombre.localeCompare(b.nombre))
      .slice(0, 60);
  }, [tiendas, busqueda]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={styles.titulo}>{titulo}</Text>
          <TextInput
            style={styles.buscador}
            placeholder="Buscar tienda o comuna"
            placeholderTextColor={colors.inkFaint}
            value={busqueda}
            onChangeText={setBusqueda}
            autoFocus
          />
          <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
            {visibles.map((t) => (
              <Pressable key={t.id} style={styles.opcion} onPress={() => onElegir(t)}>
                <Text style={styles.opcionNombre}>
                  {t.nombre} {t.id === seleccionadaId ? '✓' : ''}
                </Text>
                <Text style={styles.opcionDetalle}>
                  {t.comuna}
                  {t.id.endsWith('-prueba') ? ' · tienda de prueba' : ''}
                </Text>
              </Pressable>
            ))}
            {!visibles.length ? <Text style={styles.vacio}>Ninguna tienda coincide.</Text> : null}
          </ScrollView>
          <Pressable onPress={onCerrar} style={styles.cerrar}>
            <Text style={styles.cerrarTexto}>Cerrar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,25,22,0.42)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  titulo: { fontWeight: '700', fontSize: 17, marginBottom: spacing.md, color: colors.ink },
  buscador: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  opcion: { paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  opcionNombre: { fontWeight: '600', fontSize: 15.5, color: colors.ink },
  opcionDetalle: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  vacio: { fontSize: 14.5, color: colors.inkFaint, paddingVertical: spacing.md },
  cerrar: { marginTop: spacing.sm, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  cerrarTexto: { color: colors.inkSoft, fontWeight: '600' },
});
