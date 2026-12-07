import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, Screen, Subtitle, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { exportarTablero } from '../lib/exportar';
import { calcularIndicadores, Filtros, Semaforo } from '../lib/indicadores';
import { nombresCortos, semanaISO } from '../lib/reportes';
import { fechaHoyChile, nombreVisible, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminGestion'>;

const COLOR_SEMAFORO: Record<Semaforo, string> = { verde: colors.success, amarillo: colors.amber, rojo: colors.danger };

/**
 * "Gestión de tiendas" (E7, 2026-12-07): indicadores de las tiendas que
 * tienen personas con cuenta, con filtros por cadena, vendedor y período;
 * semáforo por tienda, quiebres por producto, cumplimiento por cadena y por
 * vendedor, y exportar todo a Excel.
 */
export default function AdminGestionScreen({ navigation }: Props) {
  const {
    tiendas,
    vendedoresDisponibles,
    cargarVendedores,
    reportesAdmin,
    cargarReportesAdmin,
    incidencias,
    incidenciasResueltas,
    cargarIncidenciasResueltas,
    productos,
    configObjetivo,
  } = useTerrenoStore();
  const [filtros, setFiltros] = useState<Filtros>({ cadena: 'todas', vendedorId: '', dias: 30, incluirPrueba: true });

  useEffect(() => {
    cargarVendedores();
    cargarReportesAdmin();
    cargarIncidenciasResueltas();
  }, [cargarVendedores, cargarReportesAdmin, cargarIncidenciasResueltas]);

  const ind = useMemo(
    () =>
      calcularIndicadores({
        tiendas,
        cuentas: vendedoresDisponibles,
        reportes: reportesAdmin,
        incidencias: [...incidencias, ...incidenciasResueltas.filter((r) => !incidencias.some((i) => i.id === r.id))],
        productos,
        config: configObjetivo,
        filtros,
        semanaActual: semanaISO(fechaHoyChile()),
      }),
    [tiendas, vendedoresDisponibles, reportesAdmin, incidencias, incidenciasResueltas, productos, configObjetivo, filtros]
  );
  const nombres = useMemo(() => nombresCortos(productos), [productos]);
  const vendedores = vendedoresDisponibles.filter((v) => v.rol !== 'externo' && tiendas.some((t) => t.vendedorAsignadoId === v.id));
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  const cambiar = (c: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...c }));

  function exportar() {
    try {
      exportarTablero(ind, productos, `gestion-tiendas-${fechaHoyChile()}.xlsx`);
      avisar('Excel descargado');
    } catch (err) {
      console.error(err);
      avisar('No se pudo exportar', 'error');
    }
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Title>Gestión de tiendas</Title>
        <Subtitle>Tiendas con personas con cuenta en la app.</Subtitle>

        {/* Filtros */}
        <View style={styles.filtros}>
          <Chips
            opciones={[
              ['todas', 'Todas'],
              ['copec', 'Copec'],
              ['shell', 'Shell'],
              ['aramco', 'Aramco'],
            ]}
            valor={filtros.cadena}
            onCambiar={(cadena) => cambiar({ cadena: cadena as Filtros['cadena'] })}
          />
          <Chips
            opciones={[
              ['7', '7 días'],
              ['30', '30 días'],
              ['90', '90 días'],
            ]}
            valor={String(filtros.dias)}
            onCambiar={(d) => cambiar({ dias: Number(d) as Filtros['dias'] })}
          />
          <Chips
            opciones={[['', 'Todos los vendedores'], ...vendedores.map((v) => [v.id, nombreVisible(v)] as [string, string])]}
            valor={filtros.vendedorId}
            onCambiar={(vendedorId) => cambiar({ vendedorId })}
          />
          <Chips
            opciones={[
              ['si', 'Con tiendas de prueba'],
              ['no', 'Sin tiendas de prueba'],
            ]}
            valor={filtros.incluirPrueba ? 'si' : 'no'}
            onCambiar={(v) => cambiar({ incluirPrueba: v === 'si' })}
          />
        </View>

        {/* Indicadores */}
        <View style={styles.grilla}>
          <Kpi titulo="Tiendas" valor={String(ind.tiendas.length)} detalle={`${ind.personasActivas} personas con cuenta`} />
          <Kpi
            titulo="Cumplimiento semanal"
            valor={pct(ind.cumplimientoSemanal.conAprobado, ind.cumplimientoSemanal.total)}
            detalle={`${ind.cumplimientoSemanal.conAprobado} de ${ind.cumplimientoSemanal.total} con reporte aprobado`}
          />
          <Kpi
            titulo={`Reportes (${filtros.dias} días)`}
            valor={String(ind.reportes.recibidos)}
            detalle={`${ind.reportes.aprobados} aprobados · ${ind.reportes.pendientes} por revisar · ${ind.reportes.rechazados} rechazados`}
          />
          <Kpi
            titulo="Incidencias sin resolver"
            valor={String(ind.incidencias.abiertas)}
            detalle={`${ind.incidencias.urgentes} urgentes · ${ind.incidencias.resueltasPeriodo} resueltas en ${filtros.dias} días`}
            alerta={ind.incidencias.urgentes > 0}
          />
          <Kpi titulo="Ciclos completados" valor={String(ind.ciclosCompletados)} detalle="objetivos cumplidos (total)" />
          <Kpi
            titulo="Productos en quiebre"
            valor={String(ind.quiebresPorProducto.filter((q) => q.quiebre > 0).length)}
            detalle="según el último reporte aprobado"
            alerta={ind.quiebresPorProducto.some((q) => q.quiebre > 0)}
          />
        </View>

        {Platform.OS === 'web' ? (
          <View style={{ marginTop: spacing.md }}>
            <PrimaryButton title="Exportar a Excel" onPress={exportar} />
            <Text style={styles.ayuda}>Tiendas, reportes por producto (con EAN), quiebres e incidencias, según los filtros.</Text>
          </View>
        ) : null}

        {/* Semáforo */}
        <Text style={styles.etiqueta}>Tiendas ({ind.tiendas.length})</Text>
        <Text style={styles.ayuda}>Verde: reportó en los últimos 7 días · amarillo: 8 a 14 · rojo: más de 14 o nunca.</Text>
        {ind.tiendas.length === 0 ? <Text style={styles.vacio}>Ninguna tienda con estos filtros.</Text> : null}
        {ind.tiendas.map((f) => (
          <Pressable
            key={f.tienda.id}
            style={({ pressed }) => [styles.fila, pressed && { opacity: 0.7 }]}
            onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: f.tienda.id })}
          >
            <View style={[styles.punto, { backgroundColor: COLOR_SEMAFORO[f.semaforo] }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.nombre}>{f.tienda.nombre}</Text>
              <Text style={styles.detalle}>
                {f.cadena} · {f.vendedorNombre} ·{' '}
                {f.diasDesdeUltimo == null ? 'sin reportes' : f.diasDesdeUltimo === 0 ? 'reportó hoy' : `hace ${f.diasDesdeUltimo} días`}
                {f.incidenciasAbiertas ? ` · ${f.incidenciasAbiertas} incidencia${f.incidenciasAbiertas > 1 ? 's' : ''}` : ''}
              </Text>
            </View>
            <Text style={styles.avance}>
              {f.contados}/{f.requeridos}
            </Text>
          </Pressable>
        ))}

        {/* Quiebres por producto */}
        <Text style={styles.etiqueta}>Quiebres por producto</Text>
        {ind.quiebresPorProducto.length === 0 ? (
          <Text style={styles.vacio}>Sin quiebres en los últimos reportes aprobados.</Text>
        ) : (
          <View style={styles.tabla}>
            <View style={[styles.filaTabla, styles.cabecera]}>
              <Text style={[styles.colNombre, styles.cabeceraTexto]}>Producto</Text>
              <Text style={[styles.colNumero, styles.cabeceraTexto]}>Quiebre</Text>
              <Text style={[styles.colNumero, styles.cabeceraTexto]}>Reponer</Text>
            </View>
            {ind.quiebresPorProducto.slice(0, 20).map((q) => (
              <View key={q.productoId} style={styles.filaTabla}>
                <Text style={styles.colNombre}>{nombres[q.productoId] ?? q.nombre}</Text>
                <Text style={[styles.colNumero, q.quiebre > 0 && { color: colors.danger, fontWeight: '700' }]}>{q.quiebre}</Text>
                <Text style={[styles.colNumero, q.reponer > 0 && { color: colors.amber, fontWeight: '700' }]}>{q.reponer}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Cumplimiento por cadena y por vendedor */}
        <Text style={styles.etiqueta}>Cumplimiento esta semana</Text>
        <View style={styles.tabla}>
          {[...ind.porCadena.map((c) => ({ k: `Cadena · ${c.cadena}`, ...c })), ...ind.porVendedor.map((v) => ({ k: `Vendedor · ${v.vendedor}`, ...v }))].map(
            (g) => (
              <View key={g.k} style={styles.filaTabla}>
                <Text style={styles.colNombre}>{g.k}</Text>
                <Text style={styles.colNumero}>
                  {g.conAprobado}/{g.total}
                </Text>
                <Text style={[styles.colNumero, { fontWeight: '700' }]}>{pct(g.conAprobado, g.total)}</Text>
              </View>
            )
          )}
        </View>
        <Text style={styles.ayuda}>Tiendas con al menos un reporte aprobado esta semana (lunes a domingo).</Text>
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

function Chips({ opciones, valor, onCambiar }: { opciones: [string, string][]; valor: string; onCambiar: (v: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
      {opciones.map(([v, texto]) => (
        <Pressable key={v} style={[styles.chip, valor === v && styles.chipActivo]} onPress={() => onCambiar(v)}>
          <Text style={[styles.chipTexto, valor === v && styles.chipTextoActivo]}>{texto}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Kpi({ titulo, valor, detalle, alerta }: { titulo: string; valor: string; detalle: string; alerta?: boolean }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiTitulo}>{titulo}</Text>
      <Text style={[styles.kpiValor, alerta && { color: colors.danger }]}>{valor}</Text>
      <Text style={styles.kpiDetalle}>{detalle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filtros: { gap: spacing.sm, marginBottom: spacing.sm },
  chip: { minHeight: 36, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.bgElevated },
  chipActivo: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTexto: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  chipTextoActivo: { color: colors.accentInk },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  kpi: { flexBasis: '48%', flexGrow: 1, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  kpiTitulo: { fontSize: 12.5, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.3 },
  kpiValor: { fontSize: 26, fontWeight: '800', color: colors.ink, marginTop: 2 },
  kpiDetalle: { fontSize: 13, color: colors.inkSoft, marginTop: 2 },
  etiqueta: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: spacing.lg, marginBottom: spacing.xs },
  ayuda: { fontSize: 13, color: colors.inkFaint, marginTop: spacing.xs, marginBottom: spacing.sm },
  vacio: { fontSize: 14.5, color: colors.inkFaint },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  punto: { width: 14, height: 14, borderRadius: 7 },
  nombre: { fontSize: 15, fontWeight: '600', color: colors.ink },
  detalle: { fontSize: 13, color: colors.inkSoft, marginTop: 1 },
  avance: { fontSize: 15, fontWeight: '700', color: colors.accent },
  tabla: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md },
  cabecera: { borderTopWidth: 0 },
  cabeceraTexto: { fontSize: 12, fontWeight: '700', color: colors.inkFaint, textTransform: 'uppercase' },
  filaTabla: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  colNombre: { flex: 1, fontSize: 14.5, color: colors.ink },
  colNumero: { width: 64, textAlign: 'center', fontSize: 14.5, color: colors.ink },
});
