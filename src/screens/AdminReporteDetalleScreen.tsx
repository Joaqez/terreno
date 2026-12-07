import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, PrimaryButton, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { estadoLinea, nombresCortos, TEXTO_ESTADO, totalLinea } from '../lib/reportes';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { RevisionReporte } from '../types';
import { TEXTO_ESTADO_REPORTE, TONO_ESTADO_REPORTE } from './MisReportesScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminReporteDetalle'>;

const TEXTO_DECISION: Record<RevisionReporte['estado'], string> = {
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  requiere_correccion: 'Pidió corrección',
};

/**
 * Detalle de un reporte de tienda para el supervisor (E3, 2026-12-07):
 * stock, exhibidor, fotos, observaciones e historial. Si está "enviado" se
 * puede aprobar, pedir corrección o rechazar (los dos últimos con motivo).
 * Al aprobar, lo contado pasa a ser lo precargado de la tienda para los vendedores.
 */
export default function AdminReporteDetalleScreen({ navigation, route }: Props) {
  const { reporteId } = route.params;
  const { reportesAdmin, reportesPorRevisar, cargarReportesAdmin, cargandoReportesAdmin, tiendas, productos, revisarReporte, vendedor } =
    useTerrenoStore();
  // El vendedor lo ve para preparar su visita; aprobar es solo de supervisores.
  const esSupervisor = vendedor.rol === 'supervisor';
  const reporte = reportesAdmin.find((r) => r.id === reporteId) ?? reportesPorRevisar.find((r) => r.id === reporteId);
  const nombres = useMemo(() => nombresCortos(productos), [productos]);
  const [decidiendo, setDecidiendo] = useState<'rechazado' | 'requiere_correccion' | null>(null);
  const [motivo, setMotivo] = useState('');

  useEffect(() => {
    if (!reportesAdmin.some((r) => r.id === reporteId)) cargarReportesAdmin();
  }, [reporteId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!reporte) {
    return <Screen>{cargandoReportesAdmin ? <ActivityIndicator color={colors.accent} /> : <Title>Reporte no encontrado</Title>}</Screen>;
  }

  const tienda = tiendas.find((t) => t.id === reporte.tiendaId);
  const porId = Object.fromEntries(productos.map((p) => [p.id, p]));
  const fecha = new Date(reporte.enviadoEn).toLocaleString('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  const filas = reporte.stock
    .map((l) => ({ l, estado: estadoLinea(l, reporte.bodegaRevisada, porId[l.productoId]) }))
    // Primero lo que necesita atención.
    .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado]);

  function decidir(estado: RevisionReporte['estado']) {
    revisarReporte(reporte!, estado, estado === 'aprobado' ? '' : motivo);
    setDecidiendo(null);
    setMotivo('');
    avisar(estado === 'aprobado' ? 'Reporte aprobado' : estado === 'rechazado' ? 'Reporte rechazado' : 'Se pidió corrección');
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Title>{tienda?.nombre ?? reporte.tiendaId}</Title>
        <Subtitle>
          {fecha} · por {reporte.autorNombre}
          {reporte.version > 1 ? ` · corrección ${reporte.version - 1}` : ''}
        </Subtitle>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Badge tone={TONO_ESTADO_REPORTE[reporte.estado]}>{TEXTO_ESTADO_REPORTE[reporte.estado]}</Badge>
          {tienda && esSupervisor ? (
            <TextLink title="Ver tienda →" onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: tienda.id })} />
          ) : null}
        </View>

        <Text style={styles.etiqueta}>Stock declarado{reporte.bodegaRevisada ? '' : ' (bodega sin revisar)'}</Text>
        <View style={styles.tarjeta}>
          <View style={[styles.filaStock, styles.cabecera]}>
            <Text style={[styles.colNombre, styles.cabeceraTexto]}>Sabor</Text>
            <Text style={[styles.colNumero, styles.cabeceraTexto]}>Exh.</Text>
            <Text style={[styles.colNumero, styles.cabeceraTexto]}>Bod.</Text>
            <Text style={[styles.colNumero, styles.cabeceraTexto]}>Total</Text>
          </View>
          {filas.map(({ l, estado }) => (
            <View key={l.productoId} style={styles.filaStock}>
              <View style={styles.colNombre}>
                <Text style={styles.nombre}>{nombres[l.productoId] ?? l.nombre}</Text>
                {estado !== 'ok' ? <Text style={[styles.estado, estilosEstado[estado]]}>{TEXTO_ESTADO[estado]}</Text> : null}
              </View>
              <Text style={styles.colNumero}>{l.exhibicion ?? '—'}</Text>
              <Text style={styles.colNumero}>{reporte.bodegaRevisada ? (l.bodega ?? '—') : '—'}</Text>
              <Text style={[styles.colNumero, { fontWeight: '700' }]}>{totalLinea(l, reporte.bodegaRevisada) ?? '—'}</Text>
            </View>
          ))}
        </View>

        {reporte.exhibicion.length ? (
          <>
            <Text style={styles.etiqueta}>Exhibidor</Text>
            <View style={styles.tarjeta}>
              {reporte.exhibicion.map((i) => (
                <View key={i.preguntaId} style={styles.respuesta}>
                  <Text style={styles.pregunta}>{i.pregunta}</Text>
                  <Text style={[styles.valor, i.respuesta === 'no' && { color: colors.danger }]}>
                    {i.respuesta === 'si' ? 'Sí' : i.respuesta === 'no' ? `No: ${i.comentario ?? ''}` : 'No aplica'}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        <Text style={styles.etiqueta}>Fotos ({reporte.fotos.length})</Text>
        <View style={styles.fotos}>
          {reporte.fotos.map((f, i) => (
            <Pressable key={f.url} style={styles.foto} onPress={() => Linking.openURL(f.url)}>
              <Image source={{ uri: f.url }} style={styles.imagen} />
              <Text style={[styles.fotoPie, f.repetida && { color: colors.danger, fontWeight: '700' }]}>
                Foto {i + 1}
                {f.repetida ? ' · ya usada en otro reporte' : ''}
              </Text>
            </Pressable>
          ))}
        </View>

        {reporte.observaciones ? (
          <>
            <Text style={styles.etiqueta}>Observaciones</Text>
            <Text style={styles.texto}>{reporte.observaciones}</Text>
          </>
        ) : null}

        {reporte.historial?.length ? (
          <>
            <Text style={styles.etiqueta}>Revisiones</Text>
            {reporte.historial.map((h) => (
              <Text key={`${h.en}-${h.estado}`} style={styles.texto}>
                {new Date(h.en).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} · {TEXTO_DECISION[h.estado]} por{' '}
                {h.porNombre} (versión {h.version}){h.motivo ? `: ${h.motivo}` : ''}
              </Text>
            ))}
          </>
        ) : null}

        {reporte.estado === 'enviado' && esSupervisor ? (
          <View style={styles.acciones}>
            {decidiendo ? (
              <>
                <Text style={styles.etiqueta}>{decidiendo === 'rechazado' ? 'Motivo del rechazo' : '¿Qué hay que corregir?'}</Text>
                <TextInput
                  style={styles.motivo}
                  value={motivo}
                  onChangeText={setMotivo}
                  multiline
                  autoFocus
                  placeholder={decidiendo === 'rechazado' ? 'Ej: Las fotos no son de esta tienda' : 'Ej: Falta contar la bodega'}
                  placeholderTextColor={colors.inkFaint}
                />
                <Text style={styles.ayuda}>La persona de la tienda verá este mensaje.</Text>
                <PrimaryButton
                  title={decidiendo === 'rechazado' ? 'Rechazar reporte' : 'Pedir corrección'}
                  disabled={!motivo.trim()}
                  onPress={() => decidir(decidiendo)}
                />
                <View style={{ alignItems: 'center', marginTop: spacing.sm }}>
                  <TextLink title="Volver" onPress={() => setDecidiendo(null)} />
                </View>
              </>
            ) : (
              <>
                <PrimaryButton title="Aprobar" onPress={() => decidir('aprobado')} />
                <Text style={styles.ayuda}>Al aprobar, lo contado pasa a ser lo precargado de la tienda para los vendedores.</Text>
                <View style={styles.otras}>
                  <TextLink title="Pedir corrección" onPress={() => setDecidiendo('requiere_correccion')} />
                  <TextLink title="Rechazar" tone="danger" onPress={() => setDecidiendo('rechazado')} />
                </View>
              </>
            )}
          </View>
        ) : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

const ORDEN = { quiebre: 0, reponer: 1, bajo: 2, sin_informar: 3, ok: 4 } as const;

const estilosEstado = StyleSheet.create({
  quiebre: { color: colors.danger },
  reponer: { color: colors.amber },
  bajo: { color: colors.amber },
  sin_informar: { color: colors.inkFaint },
  ok: {},
});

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
    paddingHorizontal: spacing.md,
  },
  cabecera: { borderTopWidth: 0 },
  cabeceraTexto: { fontSize: 12, fontWeight: '700', color: colors.inkFaint, textTransform: 'uppercase' },
  filaStock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  colNombre: { flex: 1 },
  colNumero: { width: 48, textAlign: 'center', fontSize: 15, color: colors.ink },
  nombre: { fontSize: 14.5, color: colors.ink, fontWeight: '600' },
  estado: { fontSize: 12.5, fontWeight: '700', marginTop: 1 },
  respuesta: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  pregunta: { fontSize: 14, color: colors.inkSoft },
  valor: { fontSize: 15, color: colors.ink, fontWeight: '600', marginTop: 2 },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  foto: { width: 200, maxWidth: '48%' },
  imagen: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm, backgroundColor: colors.border },
  fotoPie: { fontSize: 13, color: colors.inkSoft, marginTop: 4 },
  texto: { fontSize: 14.5, color: colors.ink, lineHeight: 21, marginBottom: 4 },
  acciones: { marginTop: spacing.lg },
  motivo: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.md,
    minHeight: 80,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.bgElevated,
    textAlignVertical: 'top',
  },
  ayuda: { fontSize: 13.5, color: colors.inkFaint, marginVertical: spacing.sm },
  otras: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, marginTop: spacing.sm },
});
