import { signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DatosSolicitud, enviarSolicitud, mensajeErrorCuenta, useEnvioSolicitud } from '../lib/cuentas';
import { auth, db } from '../lib/firebase';
import { useTerrenoStore } from '../lib/store';
import { colors, spacing } from '../theme';
import { SolicitudAcceso } from '../types';
import CamposSolicitud, { solicitudCompleta } from './CamposSolicitud';
import { PrimaryButton } from './ui';

/**
 * Lo que ve una cuenta sin perfil habilitado (2026-12-07): su solicitud
 * pendiente o rechazada, o el formulario para enviarla si no alcanzó a
 * enviarse al crear la cuenta. Escucha en vivo su solicitud y su perfil: si
 * un supervisor la aprueba mientras tiene la app abierta, entra sola.
 */
export default function CuentaPendiente() {
  const usuario = auth.currentUser;
  const enviando = useEnvioSolicitud((s) => s.enviando);
  // undefined = cargando; null = no existe
  const [solicitud, setSolicitud] = useState<SolicitudAcceso | null | undefined>(undefined);
  const [desactivada, setDesactivada] = useState(false);
  const [datos, setDatos] = useState<DatosSolicitud>({ nombre: usuario?.displayName ?? '', tipo: 'brandon', tiendaTexto: '' });
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    const sinSolicitud = onSnapshot(
      doc(db, 'solicitudesAcceso', usuario.uid),
      (snap) => setSolicitud(snap.exists() ? ({ id: snap.id, ...snap.data() } as SolicitudAcceso) : null),
      () => setSolicitud(null)
    );
    const sinPerfil = onSnapshot(doc(db, 'vendedores', usuario.uid), (snap) => {
      const perfil = snap.data();
      if (!perfil) return;
      if (perfil.activo === false) {
        setDesactivada(true);
        return;
      }
      if (perfil.rol === 'vendedor' || perfil.rol === 'supervisor') {
        // Aprobada: entra a la app sin tener que salir y volver a ingresar.
        const store = useTerrenoStore.getState();
        store.setVendedorAutenticado(usuario);
        useTerrenoStore.setState({ cuentaNoHabilitada: false, cargandoInicial: true });
        store.inicializar();
      }
    });
    return () => {
      sinSolicitud();
      sinPerfil();
    };
  }, [usuario]);

  async function enviar() {
    setError(null);
    setCargando(true);
    try {
      await enviarSolicitud(datos);
    } catch (err) {
      setError(mensajeErrorCuenta(err));
    } finally {
      setCargando(false);
    }
  }

  let contenido: React.ReactNode;
  if (solicitud === undefined || enviando) {
    contenido = <ActivityIndicator color={colors.accent} />;
  } else if (desactivada) {
    contenido = (
      <>
        <Text style={styles.titulo}>Tu cuenta está desactivada</Text>
        <Text style={styles.texto}>Si crees que es un error, habla con un supervisor de Brand On.</Text>
      </>
    );
  } else if (solicitud?.estado === 'rechazada') {
    contenido = (
      <>
        <Text style={styles.titulo}>Tu solicitud no fue aprobada</Text>
        <Text style={styles.texto}>Si crees que es un error, habla con un supervisor de Brand On.</Text>
      </>
    );
  } else if (solicitud) {
    contenido = (
      <>
        <Text style={styles.titulo}>Tu solicitud está pendiente</Text>
        <Text style={styles.texto}>
          Un supervisor de Brand On tiene que aprobar tu cuenta. Cuando lo haga, esta pantalla se abrirá sola (o vuelve a
          entrar más tarde).
        </Text>
        <Text style={styles.detalle}>
          {solicitud.nombre} · {solicitud.email}
          {solicitud.tipo === 'tienda' ? `\nTienda: ${solicitud.tiendaTexto}` : '\nBrand On'}
        </Text>
      </>
    );
  } else {
    contenido = (
      <View style={{ alignSelf: 'stretch' }}>
        <Text style={styles.titulo}>Completa tu solicitud</Text>
        <Text style={[styles.texto, { marginBottom: spacing.lg }]}>
          Un supervisor de Brand On la revisará para darte acceso.
        </Text>
        <CamposSolicitud datos={datos} onChange={setDatos} />
        {error ? <Text style={{ color: colors.danger, marginBottom: 12 }}>{error}</Text> : null}
        <PrimaryButton title="Enviar solicitud" disabled={!solicitudCompleta(datos)} loading={cargando} onPress={enviar} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.contenedor} keyboardShouldPersistTaps="handled">
      {contenido}
      <Pressable style={styles.salir} onPress={() => signOut(auth)}>
        <Text style={styles.salirTexto}>Cerrar sesión</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.bg },
  titulo: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  texto: { fontSize: 15.5, color: colors.inkSoft, textAlign: 'center', marginTop: 8, maxWidth: 380, alignSelf: 'center' },
  detalle: { fontSize: 14.5, color: colors.ink, textAlign: 'center', marginTop: spacing.lg },
  salir: { marginTop: 28, minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  salirTexto: { color: colors.accent, fontWeight: '600', fontSize: 15 },
});
