import { createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { create } from 'zustand';
import { SolicitudAcceso } from '../types';
import { auth, db } from './firebase';

/**
 * Registro con aprobación (2026-12-07, E0 del plan del perfil externo).
 *
 * "Crear cuenta" crea la cuenta de Firebase Auth y, enseguida, la solicitud
 * en `solicitudesAcceso/<uid>`. La persona no ve nada hasta que un supervisor
 * la aprueba desde el panel (AdminVendedoresScreen), lo que crea su perfil en
 * `vendedores`. Las reglas de Firestore impiden que alguien se cree el perfil
 * o se ponga un rol por su cuenta.
 */

export type DatosSolicitud = Pick<SolicitudAcceso, 'nombre' | 'tipo' | 'tiendaTexto'>;

/** true mientras se crea la cuenta y su solicitud: la pantalla de "pendiente"
 * espera en vez de pedir la solicitud otra vez (la cuenta existe un instante
 * antes que la solicitud). */
export const useEnvioSolicitud = create<{ enviando: boolean }>(() => ({ enviando: false }));

export async function enviarSolicitud(datos: DatosSolicitud) {
  const usuario = auth.currentUser;
  if (!usuario?.email) throw new Error('Sin sesión');
  const solicitud: Omit<SolicitudAcceso, 'id'> = {
    nombre: datos.nombre.trim(),
    email: usuario.email,
    tipo: datos.tipo,
    tiendaTexto: datos.tipo === 'tienda' ? datos.tiendaTexto.trim() : '',
    estado: 'pendiente',
    creadaEn: new Date().toISOString(),
  };
  // Directo y no por la cola offline: crear la cuenta ya exige señal, y si
  // esto falla la pantalla de "pendiente" vuelve a pedir la solicitud.
  await setDoc(doc(db, 'solicitudesAcceso', usuario.uid), solicitud);
}

export async function crearCuenta(email: string, password: string, datos: DatosSolicitud) {
  useEnvioSolicitud.setState({ enviando: true });
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(user, { displayName: datos.nombre.trim() }).catch(() => undefined);
    await enviarSolicitud(datos).catch((err) => console.error('No se pudo enviar la solicitud', err));
  } finally {
    useEnvioSolicitud.setState({ enviando: false });
  }
}

export async function recuperarContrasena(email: string) {
  auth.languageCode = 'es';
  await sendPasswordResetEmail(auth, email.trim());
}

/** Mensaje en español para los errores de Firebase Auth más comunes. */
export function mensajeErrorCuenta(err: unknown): string {
  const codigo = (err as { code?: string })?.code ?? '';
  switch (codigo) {
    case 'auth/email-already-in-use':
      return 'Ese correo ya tiene una cuenta. Ingresa con él o recupera tu contraseña.';
    case 'auth/invalid-email':
      return 'El correo no es válido.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/network-request-failed':
      return 'Sin conexión. Revisa tu señal e intenta de nuevo.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e intenta de nuevo.';
    default:
      return 'No se pudo completar. Intenta de nuevo.';
  }
}
