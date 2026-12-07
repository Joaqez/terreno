import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { collection, onSnapshot } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, PrimaryButton, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { avisar } from '../lib/avisos';
import { db } from '../lib/firebase';
import { useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { ComentarioIncidencia, EstadoIncidencia } from '../types';
import { TEXTO_ESTADO_INCIDENCIA, TONO_ESTADO_INCIDENCIA } from './IncidenciasScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'IncidenciaDetalle'>;

/**
 * Detalle de una incidencia (E5, 2026-12-07), para la tienda y para Brand On:
 * lo reportado, fotos y la conversación. Brand On (supervisor o vendedor
 * asignado) cambia el estado; la tienda puede reabrirla si no quedó resuelta.
 */
export default function IncidenciaDetalleScreen({ navigation, route }: Props) {
  const { incidenciaId } = route.params;
  const { vendedor, incidencias, incidenciasResueltas, cargarIncidenciasResueltas, comentarIncidencia, tiendas } =
    useTerrenoStore();
  const incidencia = incidencias.find((i) => i.id === incidenciaId) ?? incidenciasResueltas.find((i) => i.id === incidenciaId);
  const esExterno = vendedor.rol === 'externo';
  const [comentarios, setComentarios] = useState<ComentarioIncidencia[]>([]);
  const [texto, setTexto] = useState('');

  useEffect(() => {
    if (!incidencia && !esExterno) cargarIncidenciasResueltas();
  }, [incidencia, esExterno, cargarIncidenciasResueltas]);

  useEffect(() => {
    // Si la incidencia todavía no llega al servidor (recién creada sin
    // señal), las reglas rechazan la lectura: se muestra la conversación vacía.
    return onSnapshot(
      collection(db, 'incidencias', incidenciaId, 'comentarios'),
      (snap) =>
        setComentarios(
          snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ComentarioIncidencia).sort((a, b) => a.en.localeCompare(b.en))
        ),
      () => undefined
    );
  }, [incidenciaId]);

  if (!incidencia) {
    return (
      <Screen>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const tienda = tiendas.find((t) => t.id === incidencia.tiendaId);
  const fecha = (iso: string) =>
    new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function enviar(nuevoEstado?: EstadoIncidencia) {
    if (!texto.trim() && !nuevoEstado) return;
    comentarIncidencia(incidencia!, texto, nuevoEstado);
    setTexto('');
    avisar(
      nuevoEstado === 'resuelta'
        ? 'Marcada como resuelta'
        : nuevoEstado === 'en_gestion'
          ? 'Marcada en gestión'
          : nuevoEstado === 'abierta'
            ? 'Incidencia reabierta'
            : 'Mensaje enviado'
    );
  }

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Title>{incidencia.categoria}</Title>
        <Subtitle>
          N.º {incidencia.codigo} · {fecha(incidencia.creadaEn)} · por {incidencia.autorNombre}
          {!esExterno && tienda && vendedor.rol !== 'supervisor' ? ` · ${tienda.nombre}` : ''}
        </Subtitle>
        <View style={styles.estados}>
          <Badge tone={TONO_ESTADO_INCIDENCIA[incidencia.estado]}>{TEXTO_ESTADO_INCIDENCIA[incidencia.estado]}</Badge>
          {incidencia.prioridad === 'urgente' ? <Badge tone="danger">Urgente</Badge> : null}
          {vendedor.rol === 'supervisor' && tienda ? (
            <TextLink title={`${tienda.nombre} →`} onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: tienda.id })} />
          ) : null}
        </View>

        <Text style={styles.descripcion}>{incidencia.descripcion}</Text>
        {incidencia.fotos.length ? (
          <View style={styles.fotos}>
            {incidencia.fotos.map((f) => (
              <Pressable key={f.url} onPress={() => Linking.openURL(f.url)}>
                <Image source={{ uri: f.url }} style={styles.imagen} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <Text style={styles.etiqueta}>Conversación</Text>
        {comentarios.length === 0 ? (
          <Text style={styles.vacio}>
            {esExterno ? 'Todavía sin respuesta. Te avisaremos aquí.' : 'Sin mensajes todavía.'}
          </Text>
        ) : (
          comentarios.map((c) => {
            const mio = c.autorId === vendedor.id;
            return (
              <View key={c.id} style={[styles.mensaje, c.deBrandOn ? styles.mensajeBrandOn : styles.mensajeTienda, mio && styles.mensajeMio]}>
                <Text style={styles.mensajeAutor}>
                  {c.deBrandOn ? `${c.autorNombre} · Brand On` : c.autorNombre} · {fecha(c.en)}
                </Text>
                {c.texto ? <Text style={styles.mensajeTexto}>{c.texto}</Text> : null}
                {c.cambioEstado ? (
                  <Text style={styles.cambio}>Cambió el estado a "{TEXTO_ESTADO_INCIDENCIA[c.cambioEstado]}"</Text>
                ) : null}
              </View>
            );
          })
        )}

        <TextInput
          style={styles.caja}
          placeholder={esExterno ? 'Escribe un mensaje para Brand On' : 'Escribe un mensaje para la tienda'}
          placeholderTextColor={colors.inkFaint}
          value={texto}
          onChangeText={setTexto}
          multiline
        />
        <PrimaryButton title="Enviar mensaje" disabled={!texto.trim()} onPress={() => enviar()} />

        <View style={styles.acciones}>
          {esExterno ? (
            incidencia.estado === 'resuelta' ? (
              <TextLink title="No quedó resuelto: reabrir" tone="danger" onPress={() => enviar('abierta')} />
            ) : null
          ) : (
            <>
              {incidencia.estado === 'abierta' ? (
                <TextLink title="Tomarla (pasa a En gestión)" onPress={() => enviar('en_gestion')} />
              ) : null}
              {incidencia.estado !== 'resuelta' ? (
                <TextLink title="Marcar resuelta" onPress={() => enviar('resuelta')} />
              ) : (
                <TextLink title="Reabrir" tone="danger" onPress={() => enviar('abierta')} />
              )}
            </>
          )}
        </View>
        {!esExterno ? (
          <Text style={styles.ayuda}>Si escribes un mensaje antes de cambiar el estado, se envía junto con el cambio.</Text>
        ) : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  estados: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  descripcion: { fontSize: 16, color: colors.ink, lineHeight: 23, marginTop: spacing.md },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  imagen: { width: 140, height: 105, borderRadius: radius.sm, backgroundColor: colors.border },
  etiqueta: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: spacing.lg, marginBottom: spacing.sm },
  vacio: { fontSize: 14.5, color: colors.inkFaint, marginBottom: spacing.md },
  mensaje: { borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, maxWidth: '88%' },
  mensajeBrandOn: { backgroundColor: colors.accentSoft, alignSelf: 'flex-start' },
  mensajeTienda: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start' },
  mensajeMio: { alignSelf: 'flex-end' },
  mensajeAutor: { fontSize: 12.5, color: colors.inkSoft, fontWeight: '600' },
  mensajeTexto: { fontSize: 15, color: colors.ink, marginTop: 3, lineHeight: 21 },
  cambio: { fontSize: 13, color: colors.accent, fontWeight: '700', marginTop: 3 },
  caja: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: spacing.md, minHeight: 70, fontSize: 16, color: colors.ink, backgroundColor: colors.bgElevated, textAlignVertical: 'top', marginTop: spacing.sm, marginBottom: spacing.sm },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xl, marginTop: spacing.md },
  ayuda: { fontSize: 13, color: colors.inkFaint, textAlign: 'center', marginTop: spacing.sm },
});
