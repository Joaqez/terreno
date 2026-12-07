import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { signOut } from 'firebase/auth';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen, Subtitle, Title } from '../components/ui';
import { cadenaDeTienda } from '../lib/catalogo';
import { linkCorreo, linkLlamar, linkWhatsApp } from '../lib/contacto';
import { auth } from '../lib/firebase';
import TarjetaObjetivo from '../components/TarjetaObjetivo';
import { pendiente } from './BibliotecaScreen';
import { calcularAvance } from '../lib/objetivos';
import { semanaISO } from '../lib/reportes';
import { fechaHoyChile, leerPerfil, nombreVisible, primerNombre, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { Vendedor } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const VERSION = process.env.EXPO_PUBLIC_VERSION || 'desarrollo';

const NOMBRE_CADENA = { copec: 'Copec', shell: 'Shell', aramco: 'Aramco', otra: '' } as const;

/** Módulos del perfil externo. Se habilitan etapa por etapa (ver docs/plan-perfil-externo.md). */
/** Sin `listo` = todavía no existe (se muestra "Pronto"). */
const MODULOS: { clave: string; icono: keyof typeof Ionicons.glyphMap; titulo: string; detalle: string; listo?: boolean }[] = [
  { clave: 'reporte', icono: 'clipboard-outline', titulo: 'Hacer reporte', detalle: 'Stock y estado del exhibidor', listo: true },
  { clave: 'problema', icono: 'alert-circle-outline', titulo: 'Reportar un problema', detalle: 'Exhibidor, luces, productos', listo: true },
  { clave: 'objetivos', icono: 'trophy-outline', titulo: 'Mis objetivos', detalle: 'Tu avance del ciclo', listo: true },
  { clave: 'capacitaciones', icono: 'school-outline', titulo: 'Capacitaciones', detalle: 'Cursos y cuestionarios', listo: true },
  { clave: 'manuales', icono: 'document-text-outline', titulo: 'Manuales', detalle: 'Fichas y documentos', listo: true },
  { clave: 'historial', icono: 'time-outline', titulo: 'Historial', detalle: 'Tus reportes anteriores', listo: true },
];

/**
 * Inicio de la persona de tienda (perfil externo, E1 2026-12-07). Solo ve
 * su tienda y el contacto de su ejecutivo (el vendedor asignado a la tienda).
 * Los módulos (reporte, incidencias, objetivos, capacitaciones) llegan en las
 * etapas siguientes; por ahora se muestran como "Pronto".
 */
export default function ExternoInicioScreen({ navigation }: Props) {
  const { vendedor, tiendas, productos, reportesTienda, borradorReporte, iniciarReporte, incidencias, capacitaciones, misIntentos } =
    useTerrenoStore();
  const configObjetivo = useTerrenoStore((s) => s.configObjetivo);
  const avance = calcularAvance(reportesTienda, configObjetivo, semanaISO(fechaHoyChile()));
  const ultimo = reportesTienda[0];
  // Incidencias (E5): sin resolver, y en cuántas el último mensaje es de Brand On.
  const abiertas = incidencias.filter((i) => i.estado !== 'resuelta').length;
  const respondidas = incidencias.filter((i) => i.estado !== 'resuelta' && i.ultimoComentario?.deBrandOn).length;
  // Biblioteca (E6): capacitaciones obligatorias con cuestionario sin aprobar.
  const obligatoriasPendientes = capacitaciones.filter((c) => c.estado === 'publicada' && pendiente(c, misIntentos)).length;
  const porCorregir = reportesTienda.filter((r) => r.estado === 'requiere_correccion' && r.autorId === vendedor.id).length;

  function abrirModulo(clave: string) {
    if (clave === 'historial') return navigation.navigate('MisReportes');
    if (clave === 'objetivos') return navigation.navigate('MisObjetivos');
    if (clave === 'problema') return navigation.navigate('Incidencias');
    if (clave === 'capacitaciones') return navigation.navigate('Biblioteca', { seccion: 'capacitaciones' });
    if (clave === 'manuales') return navigation.navigate('Biblioteca', { seccion: 'manuales' });
    if (clave === 'reporte') {
      // Retoma el reporte a medias si hay uno; si no, empieza uno nuevo.
      if (!borradorReporte) iniciarReporte();
      navigation.navigate('ReporteStock');
    }
  }
  const tienda = tiendas.find((t) => t.id === vendedor.tiendaId);
  // undefined = cargando; null = sin ejecutivo (o no se pudo leer)
  const [ejecutivo, setEjecutivo] = useState<Vendedor | null | undefined>(undefined);
  const ejecutivoId = tienda?.vendedorAsignadoId;

  useEffect(() => {
    if (!ejecutivoId) {
      setEjecutivo(tienda ? null : undefined);
      return;
    }
    let vigente = true;
    leerPerfil(ejecutivoId)
      .then((p) => vigente && setEjecutivo(p))
      .catch(() => vigente && setEjecutivo(null));
    return () => {
      vigente = false;
    };
  }, [ejecutivoId, tienda]);

  const cadena = tienda ? NOMBRE_CADENA[cadenaDeTienda(tienda)] : '';
  const abrir = (url: string | null) => url && Linking.openURL(url);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <Title>Hola, {primerNombre(vendedor.nombre)}</Title>
        <Subtitle>Brand On · Portal de tiendas</Subtitle>

        {/* Mi tienda */}
        <View style={styles.tienda}>
          {tienda ? (
            <>
              {cadena ? <Text style={styles.cadena}>{cadena}</Text> : null}
              <Text style={styles.tiendaNombre}>{tienda.nombre.replace(/\s*\((Copec|Shell|Aramco)\)\s*$/i, '')}</Text>
              <Text style={styles.tiendaDireccion}>
                {tienda.direccion}, {tienda.comuna}
              </Text>
            </>
          ) : (
            <ActivityIndicator color={colors.accentInk} />
          )}
        </View>

        {/* Reportes devueltos para corregir (E3). */}
        {porCorregir ? (
          <Pressable style={styles.corregir} onPress={() => navigation.navigate('MisReportes')}>
            <Text style={styles.corregirTitulo}>
              {porCorregir === 1 ? 'Tienes un reporte para corregir' : `Tienes ${porCorregir} reportes para corregir`}
            </Text>
            <Text style={styles.corregirTexto}>Toca para ver qué te pidieron.</Text>
          </Pressable>
        ) : null}

        {/* Objetivo de la tienda (E4). */}
        <Pressable onPress={() => navigation.navigate('MisObjetivos')}>
          <TarjetaObjetivo avance={avance} reconocimiento={configObjetivo.reconocimiento} />
        </Pressable>
        <Text style={styles.ultimo}>
          {ultimo
            ? `Último reporte: ${new Date(ultimo.enviadoEn).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })}`
            : 'Todavía no hay reportes de tu tienda'}
        </Text>

        {/* Módulos: los que todavía no existen dicen "Pronto". */}
        <View style={styles.grilla}>
          {MODULOS.map((m) => {
            const listo = m.listo && (m.clave !== 'reporte' || (tienda && productos.length > 0));
            const titulo = m.clave === 'reporte' && borradorReporte ? (borradorReporte.corrigiendo ? 'Seguir corrección' : 'Seguir reporte') : m.titulo;
            const detalle =
              m.clave === 'reporte' && borradorReporte
                ? 'Tienes uno a medias'
                : m.clave === 'capacitaciones' && obligatoriasPendientes
                  ? `${obligatoriasPendientes} obligatoria${obligatoriasPendientes > 1 ? 's' : ''} pendiente${obligatoriasPendientes > 1 ? 's' : ''}`
                : m.clave === 'problema' && respondidas
                  ? respondidas === 1 ? 'Te respondieron' : `Te respondieron en ${respondidas}`
                  : m.clave === 'problema' && abiertas
                    ? `${abiertas} sin resolver`
                    : m.detalle;
            return (
              <Pressable
                key={m.clave}
                disabled={!listo}
                onPress={() => abrirModulo(m.clave)}
                style={({ pressed }) => [styles.modulo, listo && styles.moduloListo, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name={m.icono} size={26} color={listo ? colors.accent : colors.inkFaint} />
                <Text style={[styles.moduloTitulo, listo && { color: colors.ink }]}>{titulo}</Text>
                <Text style={styles.moduloDetalle}>{detalle}</Text>
                {!m.listo ? <Text style={styles.pronto}>Pronto</Text> : null}
              </Pressable>
            );
          })}
        </View>

        {/* Contactar a mi ejecutivo */}
        <Text style={styles.etiqueta}>Tu ejecutivo Brand On</Text>
        <View style={styles.tarjeta}>
          {ejecutivo === undefined ? (
            <ActivityIndicator color={colors.accent} />
          ) : ejecutivo === null ? (
            <Text style={styles.texto}>Tu tienda todavía no tiene un ejecutivo asignado.</Text>
          ) : (
            <>
              <Text style={styles.ejecutivoNombre}>{nombreVisible(ejecutivo)}</Text>
              <View style={styles.contactos}>
                {linkWhatsApp(ejecutivo.telefono) ? (
                  <BotonContacto icono="logo-whatsapp" texto="WhatsApp" onPress={() => abrir(linkWhatsApp(ejecutivo.telefono))} />
                ) : null}
                {linkLlamar(ejecutivo.telefono) ? (
                  <BotonContacto icono="call-outline" texto="Llamar" onPress={() => abrir(linkLlamar(ejecutivo.telefono))} />
                ) : null}
                {linkCorreo(ejecutivo.email) ? (
                  <BotonContacto icono="mail-outline" texto="Correo" onPress={() => abrir(linkCorreo(ejecutivo.email))} />
                ) : null}
              </View>
            </>
          )}
        </View>

        <View style={styles.pie}>
          <Pressable style={styles.pieBoton} onPress={() => signOut(auth)}>
            <Text style={styles.pieCerrar}>Cerrar sesión</Text>
          </Pressable>
          <Text style={styles.version}>Versión {VERSION}</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

function BotonContacto({ icono, texto, onPress }: { icono: keyof typeof Ionicons.glyphMap; texto: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.contacto, pressed && { opacity: 0.7 }]} onPress={onPress}>
      <Ionicons name={icono} size={20} color={colors.accent} />
      <Text style={styles.contactoTexto}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tienda: {
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.md,
    minHeight: 96,
    justifyContent: 'center',
  },
  cadena: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    color: colors.accentInk,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  tiendaNombre: { color: colors.accentInk, fontSize: 21, fontWeight: '700' },
  tiendaDireccion: { color: colors.accentInk, opacity: 0.85, fontSize: 14.5, marginTop: 4 },
  corregir: { backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  corregirTitulo: { fontSize: 16, fontWeight: '700', color: colors.danger },
  corregirTexto: { fontSize: 14, color: colors.ink, marginTop: 2 },
  ultimo: { fontSize: 13.5, color: colors.inkSoft, marginTop: spacing.sm, textAlign: 'center' },
  resumen: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  resumenTexto: { fontSize: 16, color: colors.ink, fontWeight: '600' },
  resumenNumero: { fontSize: 18, fontWeight: '800', color: colors.accent },
  resumenDetalle: { fontSize: 14, color: colors.inkSoft, marginTop: 2 },
  moduloListo: { borderColor: colors.accent, borderWidth: 1.5 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  modulo: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 112,
  },
  moduloTitulo: { fontSize: 15.5, fontWeight: '700', color: colors.inkSoft, marginTop: spacing.sm },
  moduloDetalle: { fontSize: 13, color: colors.inkFaint, marginTop: 2 },
  pronto: { fontSize: 12, fontWeight: '700', color: colors.amber, marginTop: spacing.sm, textTransform: 'uppercase' },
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
    padding: spacing.lg,
  },
  texto: { fontSize: 14.5, color: colors.inkSoft },
  ejecutivoNombre: { fontSize: 17, fontWeight: '700', color: colors.ink },
  contactos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  contacto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.sm,
  },
  contactoTexto: { color: colors.accent, fontWeight: '700', fontSize: 15 },
  pie: { alignItems: 'center', marginTop: spacing.xl, paddingBottom: spacing.lg },
  pieBoton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  pieCerrar: { color: colors.inkSoft, fontWeight: '600', fontSize: 15 },
  version: { fontSize: 12.5, color: colors.inkFaint, textAlign: 'center', marginTop: spacing.xs },
});
