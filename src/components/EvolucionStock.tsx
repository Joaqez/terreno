import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { nombresCortos, totalLinea } from '../lib/reportes';
import { colors, radius, spacing } from '../theme';
import { Producto, ReporteTienda } from '../types';

const MAXIMO_REPORTES = 6;

/**
 * Evolución del stock declarado de una tienda (E7, 2026-12-07): unidades
 * totales (exhibición + bodega) de cada sabor en los últimos reportes
 * aprobados, del más antiguo al más nuevo, con la diferencia entre los dos
 * últimos. Los quiebres (0) van en rojo.
 */
export default function EvolucionStock({ reportes, productos }: { reportes: ReporteTienda[]; productos: Producto[] }) {
  const nombres = useMemo(() => nombresCortos(productos), [productos]);
  const aprobados = reportes
    .filter((r) => r.estado === 'aprobado')
    .sort((a, b) => a.enviadoEn.localeCompare(b.enviadoEn))
    .slice(-MAXIMO_REPORTES);

  if (aprobados.length === 0) return <Text style={styles.vacio}>Todavía no hay reportes aprobados de esta tienda.</Text>;

  // Todos los sabores que aparecen en alguno de esos reportes.
  const sabores = new Map<string, string>();
  for (const r of aprobados) for (const l of r.stock) if (!sabores.has(l.productoId)) sabores.set(l.productoId, nombres[l.productoId] ?? l.nombre);
  const total = (r: ReporteTienda, id: string) => {
    const l = r.stock.find((x) => x.productoId === id);
    return l ? totalLinea(l, r.bodegaRevisada) : null;
  };
  const ultimo = aprobados[aprobados.length - 1];
  const anterior = aprobados.length > 1 ? aprobados[aprobados.length - 2] : null;
  const filas = [...sabores.entries()]
    .map(([id, nombre]) => {
      const a = anterior ? total(anterior, id) : null;
      const u = total(ultimo, id);
      return { id, nombre, cambio: a != null && u != null ? u - a : null, ultimo: u };
    })
    // Primero los quiebres, luego los que más bajaron.
    .sort((x, y) => Number(y.ultimo === 0) - Number(x.ultimo === 0) || (x.cambio ?? 0) - (y.cambio ?? 0) || x.nombre.localeCompare(y.nombre));

  return (
    <View style={styles.tarjeta}>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={[styles.fila, styles.cabecera]}>
            <Text style={[styles.colNombre, styles.cabeceraTexto]}>Sabor</Text>
            {aprobados.map((r) => (
              <Text key={r.id} style={[styles.colNumero, styles.cabeceraTexto]}>
                {new Date(r.enviadoEn).toLocaleDateString('es-CL', { day: 'numeric', month: 'numeric' })}
              </Text>
            ))}
            {anterior ? <Text style={[styles.colNumero, styles.cabeceraTexto]}>Cambio</Text> : null}
          </View>
          {filas.map((f) => (
            <View key={f.id} style={styles.fila}>
              <Text style={styles.colNombre} numberOfLines={1}>
                {f.nombre}
              </Text>
              {aprobados.map((r) => {
                const t = total(r, f.id);
                return (
                  <Text key={r.id} style={[styles.colNumero, t === 0 && styles.quiebre]}>
                    {t ?? '—'}
                  </Text>
                );
              })}
              {anterior ? (
                <Text
                  style={[
                    styles.colNumero,
                    f.cambio != null && f.cambio < 0 && { color: colors.danger },
                    f.cambio != null && f.cambio > 0 && { color: colors.success },
                  ]}
                >
                  {f.cambio == null ? '—' : f.cambio > 0 ? `+${f.cambio}` : String(f.cambio)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>
      <Text style={styles.nota}>
        Unidades en exhibición + bodega declaradas en los últimos {aprobados.length} reportes aprobados. 0 = quiebre.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  vacio: { fontSize: 14.5, color: colors.inkSoft },
  tarjeta: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  fila: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  cabecera: { borderTopWidth: 0 },
  cabeceraTexto: { fontSize: 12, fontWeight: '700', color: colors.inkFaint },
  colNombre: { width: 190, fontSize: 14, color: colors.ink, paddingRight: spacing.sm },
  colNumero: { width: 56, textAlign: 'center', fontSize: 14, color: colors.ink },
  quiebre: { color: colors.danger, fontWeight: '700' },
  nota: { fontSize: 12.5, color: colors.inkFaint, marginTop: spacing.sm },
});
