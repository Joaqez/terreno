import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Screen, Subtitle, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { agruparPorLinea, productosParaTienda } from '../lib/catalogo';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { Producto, Tienda } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminProductos'>;

type Cadena = 'copec' | 'shell' | 'aramco' | 'todos';
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Catálogo y stock mínimo (2026-12-07). El mínimo es por tienda y en
 * unidades totales (exhibición + bodega): si un reporte de tienda queda bajo
 * él, el sabor sale como "Inventario bajo" en el reporte, en el panel y en el
 * Excel. Vacío = sin alerta. Se ve el catálogo de cada cadena (misma regla
 * que el reporte y el pedido) y se puede fijar el mismo mínimo a toda una línea.
 */
export default function AdminProductosScreen(_: Props) {
  const { productos, actualizarProducto } = useTerrenoStore();
  const [cadena, setCadena] = useState<Cadena>('copec');
  const [busqueda, setBusqueda] = useState('');

  const lineas = useMemo(() => {
    const lista =
      cadena === 'todos' ? productos : productosParaTienda(productos, { id: `${cadena}-x` } as Tienda);
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    return agruparPorLinea(lista.filter((p) => palabras.every((w) => normalizar(`${p.nombre} ${p.sku}`).includes(w))));
  }, [productos, cadena, busqueda]);
  const conMinimo = productos.filter((p) => p.stockMinimo != null).length;

  function guardar(p: Producto, texto: string) {
    const limpio = texto.replace(/\D/g, '');
    const valor = limpio === '' ? null : parseInt(limpio, 10);
    if (valor === (p.stockMinimo ?? null)) return;
    actualizarProducto(p.id, { stockMinimo: valor });
    avisar(valor == null ? 'Sin mínimo' : `Mínimo: ${valor}`);
  }

  function aplicarALinea(items: { producto: Producto }[], texto: string) {
    const limpio = texto.replace(/\D/g, '');
    const valor = limpio === '' ? null : parseInt(limpio, 10);
    for (const { producto } of items) actualizarProducto(producto.id, { stockMinimo: valor });
    avisar(valor == null ? 'Línea sin mínimo' : `Mínimo ${valor} para toda la línea`);
  }

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>Stock mínimo</Title>
        <Subtitle>
          Unidades por tienda (exhibidor + bodega) bajo las cuales el reporte avisa "Inventario bajo". Vacío = sin aviso.{' '}
          {conMinimo} de {productos.length} productos tienen mínimo.
        </Subtitle>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {(
            [
              ['copec', 'Copec'],
              ['shell', 'Shell'],
              ['aramco', 'Aramco'],
              ['todos', 'Todo el catálogo'],
            ] as [Cadena, string][]
          ).map(([v, texto]) => (
            <Pressable key={v} style={[styles.chip, cadena === v && styles.chipActivo]} onPress={() => setCadena(v)}>
              <Text style={[styles.chipTexto, cadena === v && styles.chipTextoActivo]}>{texto}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <TextInput
          style={styles.buscador}
          placeholder="Buscar producto o EAN"
          placeholderTextColor={colors.inkFaint}
          value={busqueda}
          onChangeText={setBusqueda}
        />

        {lineas.map((l) => (
          <View key={l.clave} style={styles.grupo}>
            <View style={styles.cabecera}>
              <Text style={styles.linea}>{l.titulo}</Text>
              <TodaLaLinea onAplicar={(t) => aplicarALinea(l.items, t)} />
            </View>
            {l.items.map(({ producto, sabor }) => (
              <View key={producto.id} style={styles.fila}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sabor}>{sabor}</Text>
                  <Text style={styles.ean}>EAN {producto.sku}</Text>
                </View>
                <CampoMinimo producto={producto} onGuardar={(t) => guardar(producto, t)} />
              </View>
            ))}
          </View>
        ))}
        {!lineas.length ? <Text style={styles.vacio}>Ningún producto coincide.</Text> : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

/** Campo del mínimo: se guarda al salir del campo o con Enter. */
function CampoMinimo({ producto, onGuardar }: { producto: Producto; onGuardar: (texto: string) => void }) {
  const [texto, setTexto] = useState(producto.stockMinimo == null ? '' : String(producto.stockMinimo));
  // Si cambia desde otro lado (ej. "toda la línea"), se refleja.
  const actual = producto.stockMinimo == null ? '' : String(producto.stockMinimo);
  const [ultimo, setUltimo] = useState(actual);
  if (ultimo !== actual) {
    setUltimo(actual);
    setTexto(actual);
  }
  return (
    <TextInput
      style={[styles.campo, texto === '' && styles.campoVacio]}
      value={texto}
      onChangeText={(t) => setTexto(t.replace(/\D/g, '').slice(0, 4))}
      onBlur={() => onGuardar(texto)}
      onSubmitEditing={() => onGuardar(texto)}
      keyboardType="number-pad"
      inputMode="numeric"
      placeholder="—"
      placeholderTextColor={colors.inkFaint}
      selectTextOnFocus
    />
  );
}

function TodaLaLinea({ onAplicar }: { onAplicar: (texto: string) => void }) {
  const [texto, setTexto] = useState('');
  return (
    <View style={styles.todaLinea}>
      <TextInput
        style={[styles.campo, styles.campoChico]}
        value={texto}
        onChangeText={(t) => setTexto(t.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        inputMode="numeric"
        placeholder="—"
        placeholderTextColor={colors.inkFaint}
      />
      <Pressable hitSlop={6} onPress={() => onAplicar(texto)}>
        <Text style={styles.aplicar}>{texto === '' ? 'Quitar a todos' : 'Aplicar a todos'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 36, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.bgElevated },
  chipActivo: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTexto: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  chipTextoActivo: { color: colors.accentInk },
  buscador: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 16, color: colors.ink, backgroundColor: colors.bgElevated, marginVertical: spacing.md },
  grupo: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap', marginBottom: spacing.xs },
  linea: { fontSize: 15.5, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  todaLinea: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  aplicar: { color: colors.accent, fontWeight: '600', fontSize: 13.5 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  sabor: { fontSize: 15, fontWeight: '600', color: colors.ink },
  ean: { fontSize: 12, color: colors.inkFaint },
  campo: { width: 72, minHeight: 42, borderWidth: 1.5, borderColor: colors.accent, borderRadius: radius.sm, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.ink, backgroundColor: colors.bg },
  campoVacio: { borderColor: colors.border },
  campoChico: { width: 56, minHeight: 36, fontSize: 14 },
  vacio: { fontSize: 15, color: colors.inkFaint },
});
