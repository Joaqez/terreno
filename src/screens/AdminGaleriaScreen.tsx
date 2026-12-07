import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Screen, Subtitle, Title } from '../components/ui';
import { cadenaDeTienda } from '../lib/catalogo';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminGaleria'>;

interface Foto {
  url: string;
  tiendaId: string;
  en: string;
  origen: 'reporte' | 'visita';
  detalle: string;
  repetida?: boolean;
  reporteId?: string;
  visitaId?: string;
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Galería de fotos del exhibidor (E7, 2026-12-07): las de los reportes de
 * las personas de tienda y las de antes/después de las visitas de los
 * vendedores. Filtros por origen, cadena, período y tienda. Tocar una foto
 * abre el reporte o la visita de donde viene.
 */
export default function AdminGaleriaScreen({ navigation }: Props) {
  const { reportesAdmin, cargarReportesAdmin, visitasAdmin, cargarVisitasAdmin, tiendas } = useTerrenoStore();
  const [origen, setOrigen] = useState<'todas' | 'reporte' | 'visita'>('todas');
  const [cadena, setCadena] = useState<'todas' | 'copec' | 'shell' | 'aramco'>('todas');
  const [dias, setDias] = useState(30);
  const [busqueda, setBusqueda] = useState('');
  const { width } = useWindowDimensions();
  const columnas = width > 600 ? 4 : 3;

  useEffect(() => {
    cargarReportesAdmin();
    cargarVisitasAdmin();
  }, [cargarReportesAdmin, cargarVisitasAdmin]);

  const porId = useMemo(() => new Map(tiendas.map((t) => [t.id, t])), [tiendas]);

  const fotos = useMemo(() => {
    const desde = new Date(Date.now() - dias * 86400000).toISOString();
    const todas: Foto[] = [
      ...reportesAdmin.flatMap((r) =>
        r.fotos.map((f, i) => ({
          url: f.url,
          tiendaId: r.tiendaId,
          en: f.tomadaEn || r.enviadoEn,
          origen: 'reporte' as const,
          detalle: `Reporte · ${r.autorNombre}${r.fotos.length > 1 ? ` (${i + 1}/${r.fotos.length})` : ''}`,
          repetida: f.repetida,
          reporteId: r.id,
        }))
      ),
      ...visitasAdmin.flatMap((v) =>
        [
          v.fotoAntesUrl ? { url: v.fotoAntesUrl, cuando: 'Antes' } : null,
          v.fotoDespuesUrl ? { url: v.fotoDespuesUrl, cuando: 'Después' } : null,
        ]
          .filter((x): x is { url: string; cuando: string } => !!x)
          .map((x) => ({
            url: x.url,
            tiendaId: v.tiendaId,
            en: v.horaInicio,
            origen: 'visita' as const,
            detalle: `Visita · ${x.cuando}`,
            visitaId: v.id,
          }))
      ),
    ];
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    return todas
      .filter((f) => f.en >= desde)
      .filter((f) => origen === 'todas' || f.origen === origen)
      .filter((f) => {
        const t = porId.get(f.tiendaId);
        if (cadena !== 'todas' && (!t || cadenaDeTienda(t) !== cadena)) return false;
        const texto = normalizar(`${t?.nombre ?? f.tiendaId} ${t?.comuna ?? ''}`);
        return palabras.every((w) => texto.includes(w));
      })
      .sort((a, b) => b.en.localeCompare(a.en));
  }, [reportesAdmin, visitasAdmin, origen, cadena, dias, busqueda, porId]);

  const lado = (Math.min(width, 760) - spacing.lg * 2 - spacing.sm * (columnas - 1)) / columnas;

  return (
    <Screen>
      <Title>Fotos de exhibidores</Title>
      <Subtitle>{fotos.length} fotos. Toca una para ver el reporte o la visita.</Subtitle>

      <View style={styles.filtros}>
        <Chips
          opciones={[
            ['todas', 'Todas'],
            ['reporte', 'Reportes de tienda'],
            ['visita', 'Visitas'],
          ]}
          valor={origen}
          onCambiar={(v) => setOrigen(v as typeof origen)}
        />
        <Chips
          opciones={[
            ['todas', 'Todas las cadenas'],
            ['copec', 'Copec'],
            ['shell', 'Shell'],
            ['aramco', 'Aramco'],
          ]}
          valor={cadena}
          onCambiar={(v) => setCadena(v as typeof cadena)}
        />
        <Chips
          opciones={[
            ['7', '7 días'],
            ['30', '30 días'],
            ['90', '90 días'],
          ]}
          valor={String(dias)}
          onCambiar={(v) => setDias(Number(v))}
        />
        <TextInput
          style={styles.buscador}
          placeholder="Buscar tienda o comuna"
          placeholderTextColor={colors.inkFaint}
          value={busqueda}
          onChangeText={setBusqueda}
        />
      </View>

      <FlatList
        key={columnas}
        data={fotos}
        numColumns={columnas}
        keyExtractor={(f, i) => `${f.url}-${i}`}
        columnWrapperStyle={{ gap: spacing.sm }}
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: 40 }}
        ListEmptyComponent={<Text style={styles.vacio}>No hay fotos con estos filtros.</Text>}
        renderItem={({ item: f }) => (
          <Pressable
            style={{ width: lado }}
            onPress={() =>
              f.reporteId
                ? navigation.navigate('AdminReporteDetalle', { reporteId: f.reporteId })
                : f.visitaId && navigation.navigate('AdminVisitaDetalle', { visitaId: f.visitaId })
            }
          >
            <Image source={{ uri: f.url }} style={[styles.imagen, { width: lado, height: lado }]} />
            <Text style={styles.tienda} numberOfLines={1}>
              {porId.get(f.tiendaId)?.nombre ?? f.tiendaId}
            </Text>
            <Text style={styles.detalle} numberOfLines={1}>
              {new Date(f.en).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} · {f.detalle}
            </Text>
            {f.repetida ? <Text style={styles.repetida}>Foto repetida</Text> : null}
          </Pressable>
        )}
      />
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

const styles = StyleSheet.create({
  filtros: { gap: spacing.sm, marginBottom: spacing.md },
  chip: { minHeight: 36, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 999, justifyContent: 'center', backgroundColor: colors.bgElevated },
  chipActivo: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTexto: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  chipTextoActivo: { color: colors.accentInk },
  buscador: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 16, color: colors.ink, backgroundColor: colors.bgElevated },
  vacio: { fontSize: 15, color: colors.inkFaint, marginTop: spacing.lg },
  imagen: { borderRadius: radius.sm, backgroundColor: colors.border },
  tienda: { fontSize: 13, fontWeight: '600', color: colors.ink, marginTop: 4 },
  detalle: { fontSize: 12, color: colors.inkSoft },
  repetida: { fontSize: 12, color: colors.danger, fontWeight: '700' },
});
