import { signInWithEmailAndPassword } from 'firebase/auth';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import CamposSolicitud, { solicitudCompleta } from '../components/CamposSolicitud';
import { Field, PrimaryButton, Screen, TextLink } from '../components/ui';
import { colors, spacing } from '../theme';
import { DatosSolicitud, crearCuenta, mensajeErrorCuenta, recuperarContrasena } from '../lib/cuentas';
import { auth } from '../lib/firebase';

type Modo = 'ingresar' | 'crear' | 'recuperar';

/**
 * Inicio de sesión, "Crear cuenta" y "¿Olvidaste tu contraseña?".
 *
 * Desde 2026-12-07 cada persona se crea su cuenta, pero queda pendiente hasta
 * que un supervisor la aprueba en el panel (ver src/lib/cuentas.ts). Al
 * iniciar sesión o crear la cuenta, `App.tsx` detecta el cambio vía
 * `onAuthStateChanged`; esta pantalla no navega manualmente.
 */
export default function LoginScreen() {
  const [modo, setModo] = useState<Modo>('ingresar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [datos, setDatos] = useState<DatosSolicitud>({ nombre: '', tipo: 'brandon', tiendaTexto: '' });
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  function cambiarModo(m: Modo) {
    setModo(m);
    setError(null);
    setAviso(null);
  }

  async function ejecutar(accion: () => Promise<void>, errorFijo?: string) {
    setError(null);
    setAviso(null);
    setCargando(true);
    try {
      await accion();
    } catch (err) {
      setError(errorFijo ?? mensajeErrorCuenta(err));
    } finally {
      setCargando(false);
    }
  }

  const ingresar = () =>
    ejecutar(async () => {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    }, 'Correo o contraseña incorrectos.');

  const crear = () => ejecutar(() => crearCuenta(email, password, datos));

  const recuperar = () =>
    ejecutar(async () => {
      await recuperarContrasena(email);
      // Mismo mensaje exista o no la cuenta: no revela qué correos están registrados.
      setAviso('Si ese correo tiene cuenta, te llegará un mensaje para crear una contraseña nueva. Revisa también spam.');
    });

  const correo = (
    <Field
      label="Correo"
      placeholder="nombre@correo.cl"
      autoCapitalize="none"
      autoComplete="email"
      keyboardType="email-address"
      value={email}
      onChangeText={setEmail}
    />
  );

  return (
    <Screen>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', marginTop: 40, marginBottom: 32 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink }}>Terreno</Text>
          <Text style={{ color: colors.inkSoft, marginTop: 4 }}>
            {modo === 'crear' ? 'Crear cuenta' : modo === 'recuperar' ? 'Recuperar contraseña' : 'Bitácora de vendedores en ruta'}
          </Text>
        </View>

        {modo === 'ingresar' ? (
          <>
            {correo}
            <Field label="Contraseña" secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} />
            {error ? <Text style={{ color: colors.danger, marginBottom: 12 }}>{error}</Text> : null}
            <PrimaryButton title="Ingresar" disabled={!email || !password} loading={cargando} onPress={ingresar} />
            <View style={{ alignItems: 'center', marginTop: spacing.lg, gap: spacing.sm }}>
              <TextLink title="¿Olvidaste tu contraseña?" onPress={() => cambiarModo('recuperar')} />
              <TextLink title="¿No tienes cuenta? Créala aquí" onPress={() => cambiarModo('crear')} />
            </View>
          </>
        ) : null}

        {modo === 'crear' ? (
          <>
            <CamposSolicitud datos={datos} onChange={setDatos} />
            {correo}
            <Field
              label="Contraseña"
              secureTextEntry
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
              hint="Al menos 6 caracteres."
            />
            <Text style={{ color: colors.inkSoft, marginBottom: 12, fontSize: 14.5 }}>
              Un supervisor de Brand On tiene que aprobar tu cuenta antes de que puedas usar la app.
            </Text>
            {error ? <Text style={{ color: colors.danger, marginBottom: 12 }}>{error}</Text> : null}
            <PrimaryButton
              title="Crear cuenta"
              disabled={!email || password.length < 6 || !solicitudCompleta(datos)}
              loading={cargando}
              onPress={crear}
            />
            <View style={{ alignItems: 'center', marginTop: spacing.lg }}>
              <TextLink title="Ya tengo cuenta" onPress={() => cambiarModo('ingresar')} />
            </View>
          </>
        ) : null}

        {modo === 'recuperar' ? (
          <>
            {correo}
            {error ? <Text style={{ color: colors.danger, marginBottom: 12 }}>{error}</Text> : null}
            {aviso ? <Text style={{ color: colors.ink, marginBottom: 12 }}>{aviso}</Text> : null}
            <PrimaryButton title="Enviar correo" disabled={!email} loading={cargando} onPress={recuperar} />
            <View style={{ alignItems: 'center', marginTop: spacing.lg }}>
              <TextLink title="Volver a ingresar" onPress={() => cambiarModo('ingresar')} />
            </View>
          </>
        ) : null}
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}
