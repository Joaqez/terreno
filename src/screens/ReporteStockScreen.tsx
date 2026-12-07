import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { siguientePaso } from '../components/BarraReporte';
import { PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { agruparPorLinea } from '../lib/catalogo';
import { enReporteTienda, estadoLinea, TEXTO_ESTADO, totalLinea } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { LineaStock, Producto } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ReporteStock'>;

/**
 * Paso 1 del reporte de tienda (E2, 2026-12-07): unidades de cada sabor en
 * el exhibidor y en la bodega. Un casillero vacío es "no informado", distinto
 * de 0. Para seguir hay que informar todo (la bodega, salvo "No pude revisar
 * la bodega"); "0 en lo vacío" llena una línea de una vez.
 */
export default function ReporteStockScreen({ navigation }: Props) {
  const { borradorReporte: b, actualizarBorradorReporte, productos, preguntasMantencion } = useTerrenoStore();

  const porId = useMemo(() => Object.fromEntries(productos.map((p) => [p.id, p])), [productos]);
  const lineas = useMemo(() => {
    if (!b) return [];
    // El borrador guarda la lista de productos con que empezó; si alguno ya
    // no está en el catálogo se arma con los datos copiados.
    const prods: Producto[] = b.stock.map(
      (l) => porId[l.productoId] ?? { id: l.productoId, nombre: l.nombre, sku: l.sku, marca: '' }
    );
    return agruparPorLinea(prods);
  }, [b?.stock.length, porId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!b) return null;
  const borrador = b;
  const linea = (id: string) => borrador.stock.find((l) => l.productoId === id)!;
  const faltan = borrador.stock.filter((l) => totalLinea(l, borrador.bodegaRevisada) == null).length;

  function cambiar(id: string, campo: 'exhibicion' | 'bodega', texto: string) {
    const limpio = texto.replace(/\D/g, '').slice(0, 4);
    const valor = limpio === '' ? null : parseInt(limpio, 10);
    actualizarBorradorReporte({
      stock: borrador.stock.map((l) => (l.productoId === id ? { ...l, [campo]: valor } : l)),
    });
  }

  function ceroEnVacios(ids: string[]) {
    actualizarBorradorReporte({
      stock: borrador.stock.map((l) =>
        ids.includes(l.productoId)
          ? { ...l, exhibicion: l.exhibicion ?? 0, bodega: borrador.bodegaRevisada ? (l.bodega ?? 0) : l.bodega }
          : l
      ),
    });
  }

  return (
    <Screen>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>Stock en tienda</Title>
        <Subtitle>Cuenta las unidades de cada sabor. Si no hay, pon 0.</Subtitle>

        <Pressable
          style={styles.casilla}
          onPress={() => actualizarBorradorReporte({ bodegaRevisada: !borrador.bodegaRevisada })}
        >
          <View style={[styles.cuadrito, !borrador.bodegaRevisada && styles.cuadritoMarcado]}>
            {!borrador.bodegaRevisada ? <Text style={styles.check}>✓</Text> : null}
          </View>
          <Text style={styles.casillaTexto}>No pude revisar la bodega</Text>
        </Pressable>

        {lineas.map((l) => (
          <View key={l.clave} style={styles.grupo}>
            <View style={styles.grupoCabecera}>
              <Text style={styles.grupoTitulo}>{l.titulo}</Text>
              <Pressable hitSlop={6} onPress={() => ceroEnVacios(l.items.map((i) => i.producto.id))}>
                <Text style={styles.accion}>0 en lo vacío</Text>
              </Pressable>
            </View>
            <View style={styles.columnas}>
              <Text style={[styles.columna, { flex: 1 }]}>Sabor</Text>
              <Text style={[styles.columna, styles.colNumero]}>Exhibidor</Text>
              <Text style={[styles.columna, styles.colNumero]}>Bodega</Text>
            </View>
            {l.items.map(({ producto, sabor }) => {
              const ls: LineaStock = linea(producto.id);
              const estado = estadoLinea(ls, borrador.bodegaRevisada, porId[producto.id]);
              return (
                <View key={producto.id} style={styles.fila}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sabor}>{sabor}</Text>
                    {estado !== 'ok' && estado !== 'sin_informar' ? (
                      <Text style={[styles.estado, estilosEstado[estado]]}>{TEXTO_ESTADO[estado]}</Text>
                    ) : null}
                  </View>
                  <Casillero valor={ls.exhibicion} onChange={(t) => cambiar(producto.id, 'exhibicion', t)} />
                  {borrador.bodegaRevisada ? (
                    <Casillero valor={ls.bodega} onChange={(t) => cambiar(producto.id, 'bodega', t)} />
                  ) : (
                    <Text style={[styles.colNumero, styles.noRevisada]}>—</Text>
                  )}
                </View>
              );
            })}
          </View>
        ))}
        <View style={{ height: spacing.lg }} />
      </ScrollView>

      <View style={styles.pie}>
        {faltan ? <Text style={styles.faltan}>Faltan {faltan} {faltan === 1 ? 'sabor' : 'sabores'} por informar</Text> : null}
        <PrimaryButton
          title="Continuar"
          disabled={faltan > 0}
          onPress={() => navigation.navigate(siguientePaso('ReporteStock', preguntasMantencion.some(enReporteTienda)))}
        />
      </View>
    </Screen>
  );
}

function Casillero({ valor, onChange }: { valor: number | null; onChange: (t: string) => void }) {
  return (
    <TextInput
      style={[styles.casillero, valor == null && styles.casilleroVacio]}
      value={valor == null ? '' : String(valor)}
      onChangeText={onChange}
      keyboardType="number-pad"
      inputMode="numeric"
      placeholder="—"
      placeholderTextColor={colors.inkFaint}
      maxLength={4}
      selectTextOnFocus
    />
  );
}

const estilosEstado = StyleSheet.create({
  quiebre: { color: colors.danger },
  reponer: { color: colors.amber },
  bajo: { color: colors.amber },
});

const styles = StyleSheet.create({
  casilla: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, marginBottom: spacing.sm },
  cuadrito: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.inkSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cuadritoMarcado: { backgroundColor: colors.accent, borderColor: colors.accent },
  check: { color: colors.accentInk, fontWeight: '700', fontSize: 14 },
  casillaTexto: { fontSize: 15.5, color: colors.ink },
  grupo: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  grupoCabecera: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  grupoTitulo: { fontSize: 15.5, fontWeight: '700', color: colors.ink, flex: 1 },
  accion: { color: colors.accent, fontWeight: '600', fontSize: 14 },
  columnas: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: 2 },
  columna: { fontSize: 12.5, fontWeight: '700', color: colors.inkFaint, textTransform: 'uppercase' },
  colNumero: { width: 76, textAlign: 'center' },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sabor: { fontSize: 15.5, color: colors.ink, fontWeight: '600' },
  estado: { fontSize: 12.5, fontWeight: '700', marginTop: 1 },
  casillero: {
    width: 76,
    minHeight: 44,
    borderWidth: 1.5,
    borderColor: colors.accent,
    borderRadius: radius.sm,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    backgroundColor: colors.bg,
  },
  casilleroVacio: { borderColor: colors.border },
  noRevisada: { fontSize: 17, color: colors.inkFaint },
  pie: { paddingTop: spacing.md, gap: spacing.sm },
  faltan: { fontSize: 14, color: colors.inkSoft, textAlign: 'center' },
});
