import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Chips from '../components/Chips';
import MapaLeaflet from '../components/MapaLeaflet';
import { PuntoMapa } from '../components/mapaTipos';
import { Screen, Subtitle, TextLink, Title } from '../components/ui';
import { cadenaDeTienda } from '../lib/catalogo';
import { calcularIndicadores, nombreCadena, Semaforo } from '../lib/indicadores';
import { semanaISO } from '../lib/reportes';
import { fechaHoyChile, nombreVisible, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminMapa'>;
type Vista = 'visitas' | 'reportes';

const COLOR: Record<Semaforo | 'gris', string> = {
  verde: colors.success,
  amarillo: colors.amber,
  rojo: colors.danger,
  gris: '#8A9692',
};

/**
 * Mapa de tiendas (E7, 2026-12-07) con OpenStreetMap. Dos vistas:
 * - Visitas: todas las tiendas, por la última visita o gestión de Brand On
 *   (verde ≤ 7 días, amarillo 8–30, rojo más o ninguna entre las últimas 1000).
 * - Reportes de tienda: las tiendas con personas con cuenta, con el mismo
 *   semáforo del tablero "Gestión de tiendas".
 * Las tiendas con coordenadas por confirmar se dibujan huecas.
 */
export default function AdminMapaScreen({ navigation, route }: Props) {
  const {
    tiendas,
    vendedoresDisponibles,
    cargarVendedores,
    visitasAdmin,
    cargarVisitasAdmin,
    cargandoVisitasAdmin,
    reportesAdmin,
    cargarReportesAdmin,
    incidencias,
    productos,
    configObjetivo,
  } = useTerrenoStore();
  const [vista, setVista] = useState<Vista>(route.params?.vista ?? 'visitas');
  const [cadena, setCadena] = useState('todas');
  const [zona, setZona] = useState('todas');
  const [vendedorId, setVendedorId] = useState('');
  const [elegidaId, setElegidaId] = useState<string | null>(null);

  useEffect(() => {
    cargarVendedores();
    if (!visitasAdmin.length) cargarVisitasAdmin();
    cargarReportesAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ahora = Date.now();
  // Última visita (presencial o gestión) por tienda.
  const ultimaVisita = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of visitasAdmin) {
      const f = v.horaFin || v.horaInicio;
      if (f && (!m.has(v.tiendaId) || f > m.get(v.tiendaId)!)) m.set(v.tiendaId, f);
    }
    return m;
  }, [visitasAdmin]);

  const ind = useMemo(
    () =>
      calcularIndicadores({
        tiendas,
        cuentas: vendedoresDisponibles,
        reportes: reportesAdmin,
        incidencias,
        productos,
        config: configObjetivo,
        filtros: { cadena: 'todas', vendedorId: '', dias: 30, incluirPrueba: true },
        semanaActual: semanaISO(fechaHoyChile()),
      }),
    [tiendas, vendedoresDisponibles, reportesAdmin, incidencias, productos, configObjetivo]
  );
  const filaReporte = useMemo(() => new Map(ind.tiendas.map((f) => [f.tienda.id, f])), [ind]);

  const filtradas = tiendas.filter(
    (t) =>
      (vista === 'reportes' ? filaReporte.has(t.id) : !t.id.endsWith('-prueba')) &&
      (cadena === 'todas' || cadenaDeTienda(t) === cadena) &&
      (zona === 'todas' || (zona === 'santiago' ? t.esMinima : !t.esMinima)) &&
      (!vendedorId || (vendedorId === 'sin' ? !t.vendedorAsignadoId : t.vendedorAsignadoId === vendedorId))
  );
  const conCoordenadas = filtradas.filter((t) => typeof t.lat === 'number' && typeof t.lng === 'number');

  const diasDesde = (iso?: string) => (iso ? Math.floor((ahora - Date.parse(iso)) / 86400000) : null);
  const semaforoVisita = (id: string): Semaforo => {
    const d = diasDesde(ultimaVisita.get(id));
    return d == null ? 'rojo' : d <= 7 ? 'verde' : d <= 30 ? 'amarillo' : 'rojo';
  };
  const colorDe = (id: string) => COLOR[vista === 'reportes' ? (filaReporte.get(id)?.semaforo ?? 'rojo') : semaforoVisita(id)];

  const puntos: PuntoMapa[] = conCoordenadas.map((t) => ({
    id: t.id,
    lat: t.lat!,
    lng: t.lng!,
    color: colorDe(t.id),
    hueco: !!t.ubicacionPorConfirmar,
    titulo: t.nombre,
  }));

  const conteo = { verde: 0, amarillo: 0, rojo: 0 } as Record<Semaforo, number>;
  for (const t of conCoordenadas) {
    conteo[vista === 'reportes' ? (filaReporte.get(t.id)?.semaforo ?? 'rojo') : semaforoVisita(t.id)]++;
  }

  const elegida = tiendas.find((t) => t.id === elegidaId);
  const vendedores = vendedoresDisponibles.filter((v) => v.rol !== 'externo' && tiendas.some((t) => t.vendedorAsignadoId === v.id));
  const textoDias = (d: number | null, nunca: string, verbo: string) =>
    d == null ? nunca : d === 0 ? `${verbo} hoy` : `${verbo} hace ${d} día${d === 1 ? '' : 's'}`;

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        <Title>Mapa de tiendas</Title>
        <Subtitle>
          {vista === 'visitas' ? 'Según la última visita o gestión de Brand On' : 'Tiendas con personas con cuenta, según sus reportes'}
        </Subtitle>

        <View style={styles.filtros}>
          <Chips
            opciones={[
              ['visitas', 'Visitas'],
              ['reportes', 'Reportes de tienda'],
            ]}
            valor={vista}
            onCambiar={(v) => {
              setVista(v as Vista);
              setElegidaId(null);
            }}
          />
          <Chips
            opciones={[
              ['todas', 'Todas'],
              ['copec', 'Copec'],
              ['shell', 'Shell'],
              ['aramco', 'Aramco'],
            ]}
            valor={cadena}
            onCambiar={setCadena}
          />
          <Chips
            opciones={[
              ['todas', 'Santiago y región'],
              ['santiago', 'Visita presencial'],
              ['region', 'Región'],
            ]}
            valor={zona}
            onCambiar={setZona}
          />
          <Chips
            opciones={[
              ['', 'Todos los vendedores'],
              ...vendedores.map((v) => [v.id, nombreVisible(v)] as [string, string]),
              ['sin', 'Sin asignar'],
            ]}
            valor={vendedorId}
            onCambiar={setVendedorId}
          />
        </View>

        <MapaLeaflet puntos={puntos} seleccionadoId={elegidaId} onElegir={setElegidaId} />

        <View style={styles.leyenda}>
          <Punto color={COLOR.verde} texto={`${vista === 'visitas' ? '≤ 7 días' : 'reportó ≤ 7 días'} (${conteo.verde})`} />
          <Punto color={COLOR.amarillo} texto={`${vista === 'visitas' ? '8 a 30 días' : '8 a 14 días'} (${conteo.amarillo})`} />
          <Punto color={COLOR.rojo} texto={`${vista === 'visitas' ? 'más o sin visitas' : 'más o nunca'} (${conteo.rojo})`} />
          <Punto color={COLOR.gris} hueco texto="hueco = ubicación por confirmar" />
        </View>
        {vista === 'visitas' && cargandoVisitasAdmin ? <Text style={styles.ayuda}>Cargando visitas…</Text> : null}
        {filtradas.length > conCoordenadas.length ? (
          <Text style={styles.ayuda}>
            {filtradas.length - conCoordenadas.length} tienda{filtradas.length - conCoordenadas.length === 1 ? '' : 's'} sin
            coordenadas no aparece{filtradas.length - conCoordenadas.length === 1 ? '' : 'n'} en el mapa.
          </Text>
        ) : null}

        {elegida ? (
          <View style={styles.tarjeta}>
            <Text style={styles.nombre}>{elegida.nombre}</Text>
            <Text style={styles.detalle}>
              {nombreCadena(elegida)} · {elegida.comuna} ·{' '}
              {nombreVisible(vendedoresDisponibles.find((v) => v.id === elegida.vendedorAsignadoId), 'Sin asignar')}
            </Text>
            <Text style={styles.detalle}>
              {textoDias(diasDesde(ultimaVisita.get(elegida.id)), 'Sin visitas entre las últimas 1000', 'Última visita')}
            </Text>
            {filaReporte.get(elegida.id) ? (
              <Text style={styles.detalle}>
                {textoDias(filaReporte.get(elegida.id)!.diasDesdeUltimo, 'Sin reportes de tienda', 'Último reporte de tienda')}
                {' · '}objetivo {filaReporte.get(elegida.id)!.contados}/{filaReporte.get(elegida.id)!.requeridos}
              </Text>
            ) : null}
            {elegida.ubicacionPorConfirmar ? <Text style={styles.detalle}>Ubicación aproximada (por confirmar).</Text> : null}
            <View style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}>
              <TextLink title="Ver ficha de la tienda →" onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: elegida.id })} />
            </View>
          </View>
        ) : (
          <Text style={styles.ayuda}>Toca una tienda para ver su detalle.</Text>
        )}
      </ScrollView>
    </Screen>
  );
}

function Punto({ color, texto, hueco }: { color: string; texto: string; hueco?: boolean }) {
  return (
    <View style={styles.punto}>
      <View
        style={[
          styles.circulo,
          hueco ? { borderWidth: 2, borderColor: color, borderStyle: 'dashed' } : { backgroundColor: color },
        ]}
      />
      <Text style={styles.puntoTexto}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filtros: { gap: spacing.sm, marginBottom: spacing.md },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs, marginTop: spacing.sm },
  punto: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  circulo: { width: 12, height: 12, borderRadius: 6 },
  puntoTexto: { fontSize: 13.5, color: colors.inkSoft },
  ayuda: { fontSize: 13.5, color: colors.inkSoft, marginTop: spacing.sm },
  tarjeta: {
    marginTop: spacing.md,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  nombre: { fontSize: 16, fontWeight: '700', color: colors.ink },
  detalle: { fontSize: 14, color: colors.inkSoft },
});
