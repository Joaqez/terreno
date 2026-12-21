import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import SelectorTienda from '../components/SelectorTienda';
import { Field, PrimaryButton, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { avisar } from '../lib/avisos';
import { nombreVisible, SIN_META_DIARIA, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { JefeTienda } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminVendedorDetalle'>;

export default function AdminVendedorDetalleScreen({ navigation, route }: Props) {
  const { vendedorId } = route.params;
  const { vendedor: yo, vendedoresDisponibles, tiendas, actualizarVendedor, actualizarTienda } = useTerrenoStore();
  const vendedor = vendedoresDisponibles.find((v) => v.id === vendedorId);
  // Lista de tiendas del vendedor (2026-11-30): "Quitar" la deja sin asignar
  // (no borra la tienda). Con la ruta en vivo, le desaparece de la ruta al
  // instante si todavía no la visitó hoy.
  const tiendasAsignadas = tiendas
    .filter((t) => t.vendedorAsignadoId === vendedorId)
    .sort((a, b) => Number(b.esMinima) - Number(a.esMinima) || a.nombre.localeCompare(b.nombre));
  const [quitandoId, setQuitandoId] = useState<string | null>(null);
  const [minimoTexto, setMinimoTexto] = useState(String(Math.max(0, vendedor?.minimoDiario ?? 0)));
  const [nombreTexto, setNombreTexto] = useState(vendedor?.nombre.includes('@') ? '' : (vendedor?.nombre ?? ''));
  const [telefonoTexto, setTelefonoTexto] = useState(vendedor?.telefono ?? '');
  const [eligiendoTienda, setEligiendoTienda] = useState(false);
  const [confirmandoDesactivar, setConfirmandoDesactivar] = useState(false);

  if (!vendedor) {
    return (
      <Screen>
        <Title>Vendedor no encontrado</Title>
      </Screen>
    );
  }

  const esExterno = vendedor.rol === 'externo';
  const desactivada = vendedor.activo === false;
  const suTienda = tiendas.find((t) => t.id === vendedor.tiendaId);
  const sinMeta = vendedor.minimoDiario === SIN_META_DIARIA;

  function guardarMinimo() {
    const numero = parseInt(minimoTexto, 10);
    const minimo = isNaN(numero) ? 0 : Math.max(numero, 0);
    if (minimo === vendedor!.minimoDiario) return;
    actualizarVendedor(vendedorId, { minimoDiario: minimo });
    avisar('Meta guardada');
  }

  function guardarNombre() {
    const nombre = nombreTexto.trim();
    if (!nombre || nombre === vendedor!.nombre) return;
    actualizarVendedor(vendedorId, { nombre });
    avisar('Nombre guardado');
  }

  function guardarTelefono() {
    const telefono = telefonoTexto.trim();
    if (telefono === (vendedor!.telefono ?? '')) return;
    actualizarVendedor(vendedorId, { telefono });
    avisar('Teléfono guardado');
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Title>{nombreVisible(vendedor)}</Title>
      <Subtitle>
        {vendedor.email}
        {esExterno ? ' · persona de tienda' : ''}
      </Subtitle>

      {desactivada ? (
        <View style={styles.aviso}>
          <Text style={styles.avisoTexto}>Cuenta desactivada: no puede entrar a la app.</Text>
          <TextLink
            title="Reactivar cuenta"
            onPress={() => {
              actualizarVendedor(vendedorId, { activo: true });
              avisar('Cuenta reactivada');
            }}
          />
        </View>
      ) : null}

      {/* Algunas cuentas tienen el correo como nombre; aquí se corrige. */}
      <Field
        label="Nombre"
        placeholder="Ej: Benjamín"
        value={nombreTexto}
        onChangeText={setNombreTexto}
        onBlur={guardarNombre}
        onSubmitEditing={guardarNombre}
        hint={vendedor.nombre.includes('@') ? 'Esta cuenta todavía no tiene nombre: se muestra la parte del correo.' : undefined}
      />

      {esExterno ? (
        <>
          {/* Persona de tienda (E1): ve solo esta tienda. */}
          <Text style={styles.etiqueta}>Su tienda</Text>
          <Pressable style={styles.selector} onPress={() => setEligiendoTienda(true)}>
            <Text style={styles.selectorTexto}>{suTienda ? suTienda.nombre : (vendedor.tiendaId ?? 'Sin tienda')}</Text>
            <Text style={styles.selectorAyuda}>Solo ve esta tienda. Toca para cambiarla.</Text>
          </Pressable>
          {suTienda ? (
            <TextLink title="Ver tienda →" onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: suTienda.id })} />
          ) : null}
          <SelectorTienda
            visible={eligiendoTienda}
            titulo={`Tienda de ${nombreVisible(vendedor)}`}
            seleccionadaId={vendedor.tiendaId}
            onCerrar={() => setEligiendoTienda(false)}
            onElegir={(t) => {
              setEligiendoTienda(false);
              if (t.id === vendedor.tiendaId) return;
              // El jefe enlazado era de la tienda anterior: se suelta.
              actualizarVendedor(vendedorId, { tiendaId: t.id, ...(vendedor.jefeTiendaId ? { jefeTiendaId: '' } : {}) });
              avisar(`Ahora ve ${t.nombre}`);
            }}
          />
          {suTienda ? <EnlaceJefe vendedorId={vendedorId} /> : null}
        </>
      ) : (
        <>
          <Field
            label="Teléfono"
            placeholder="Ej: 9 1234 5678"
            keyboardType="phone-pad"
            value={telefonoTexto}
            onChangeText={setTelefonoTexto}
            onBlur={guardarTelefono}
            onSubmitEditing={guardarTelefono}
            hint="Lo ven las personas de las tiendas que tiene asignadas, para llamarlo o escribirle por WhatsApp."
          />

          <Text style={styles.etiqueta}>Rol</Text>
          <View style={styles.filaBotones}>
            <Pressable
              style={[styles.pill, vendedor.rol === 'vendedor' && styles.pillActiva]}
              onPress={() => {
                actualizarVendedor(vendedorId, { rol: 'vendedor' });
                avisar('Rol: vendedor');
              }}
            >
              <Text style={[styles.pillTexto, vendedor.rol === 'vendedor' && styles.pillTextoActivo]}>Vendedor</Text>
            </Pressable>
            <Pressable
              style={[styles.pill, vendedor.rol === 'supervisor' && styles.pillActiva]}
              onPress={() => {
                actualizarVendedor(vendedorId, { rol: 'supervisor' });
                avisar('Rol: supervisor');
              }}
            >
              <Text style={[styles.pillTexto, vendedor.rol === 'supervisor' && styles.pillTextoActivo]}>Supervisor</Text>
            </Pressable>
          </View>

          <Text style={styles.etiqueta}>Meta de tiendas mínimas por día</Text>
          {/* "Sin meta diaria" (2026-12-07): su Inicio muestra solo cuántas visitó. */}
          <View style={[styles.filaBotones, { marginBottom: spacing.md }]}>
            <Pressable
              style={[styles.pill, !sinMeta && styles.pillActiva]}
              onPress={() => {
                if (!sinMeta) return;
                actualizarVendedor(vendedorId, { minimoDiario: 0 });
                setMinimoTexto('0');
                avisar('Con meta diaria');
              }}
            >
              <Text style={[styles.pillTexto, !sinMeta && styles.pillTextoActivo]}>Con meta</Text>
            </Pressable>
            <Pressable
              style={[styles.pill, sinMeta && styles.pillActiva]}
              onPress={() => {
                if (sinMeta) return;
                actualizarVendedor(vendedorId, { minimoDiario: SIN_META_DIARIA });
                avisar('Sin meta diaria');
              }}
            >
              <Text style={[styles.pillTexto, sinMeta && styles.pillTextoActivo]}>Sin meta diaria</Text>
            </Pressable>
          </View>
          {sinMeta ? (
            <Text style={styles.info}>Su Inicio muestra solo cuántas tiendas visitó en el día, sin "X de Y".</Text>
          ) : (
            <>
              <Field
                label="Meta diaria"
                placeholder="0 = sin fijar (usa el total asignado)"
                keyboardType="numeric"
                value={minimoTexto}
                onChangeText={setMinimoTexto}
                onBlur={guardarMinimo}
                hint="0 significa que la meta será el total de tiendas asignadas."
              />
              <PrimaryButton title="Guardar meta" onPress={guardarMinimo} />
            </>
          )}

          <Text style={styles.etiqueta}>Fotos de la visita</Text>
          {/* Para quien abre canales nuevos: tiendas sin nuestro exhibidor (2026-12-21). */}
          <View style={[styles.filaBotones, { marginBottom: spacing.md }]}>
            <Pressable
              style={[styles.pill, !vendedor.puedeOmitirFotos && styles.pillActiva]}
              onPress={() => {
                if (!vendedor.puedeOmitirFotos) return;
                actualizarVendedor(vendedorId, { puedeOmitirFotos: false });
                avisar('Fotos obligatorias');
              }}
            >
              <Text style={[styles.pillTexto, !vendedor.puedeOmitirFotos && styles.pillTextoActivo]}>Obligatorias</Text>
            </Pressable>
            <Pressable
              style={[styles.pill, vendedor.puedeOmitirFotos && styles.pillActiva]}
              onPress={() => {
                if (vendedor.puedeOmitirFotos) return;
                actualizarVendedor(vendedorId, { puedeOmitirFotos: true });
                avisar('Puede marcar "No aplica"');
              }}
            >
              <Text style={[styles.pillTexto, vendedor.puedeOmitirFotos && styles.pillTextoActivo]}>Puede marcar "No aplica"</Text>
            </Pressable>
          </View>
          {vendedor.puedeOmitirFotos ? (
            <Text style={styles.info}>En las fotos de antes y después verá un botón "No aplica" (tiendas nuevas sin exhibidor).</Text>
          ) : null}

          <Text style={styles.etiqueta}>Tiendas asignadas ({tiendasAsignadas.length})</Text>
          <Text style={styles.info}>Para asignarle una tienda, búscala en "Administración de tiendas".</Text>
          {tiendasAsignadas.length === 0 ? (
            <Text style={[styles.info, styles.vacio]}>No tiene tiendas asignadas.</Text>
          ) : (
            <View style={styles.lista}>
              {tiendasAsignadas.map((t, i) => (
                <View key={t.id} style={[styles.fila, i > 0 && styles.filaBorde]}>
                  <Pressable
                    style={styles.filaTexto}
                    onPress={() => navigation.navigate('AdminTiendaDetalle', { tiendaId: t.id })}
                  >
                    <Text style={styles.tiendaNombre}>{t.nombre}</Text>
                    <Text style={styles.tiendaComuna}>
                      {t.comuna}
                      {t.esMinima ? '' : ' · región'}
                    </Text>
                  </Pressable>
                  {quitandoId === t.id ? (
                    <View style={styles.confirmar}>
                      <TextLink
                        title="Sí, quitar"
                        tone="danger"
                        onPress={() => {
                          actualizarTienda(t.id, { vendedorAsignadoId: '' });
                          setQuitandoId(null);
                          avisar(`${t.nombre} quedó sin asignar`);
                        }}
                      />
                      <TextLink title="No" onPress={() => setQuitandoId(null)} />
                    </View>
                  ) : (
                    <TextLink title="Quitar" tone="danger" onPress={() => setQuitandoId(t.id)} />
                  )}
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {/* Desactivar (E1): no borra nada, solo le corta el acceso (lo exigen
          las reglas). No se puede desactivar la propia cuenta. */}
      {!desactivada && vendedorId !== yo.id ? (
        <>
          <Text style={styles.etiqueta}>Acceso</Text>
          {confirmandoDesactivar ? (
            <View style={styles.confirmarBloque}>
              <Text style={styles.info}>¿Desactivar la cuenta? No podrá entrar a la app. Se puede reactivar después.</Text>
              <View style={styles.confirmar}>
                <TextLink
                  title="Sí, desactivar"
                  tone="danger"
                  onPress={() => {
                    actualizarVendedor(vendedorId, { activo: false });
                    setConfirmandoDesactivar(false);
                    avisar('Cuenta desactivada');
                  }}
                />
                <TextLink title="No" onPress={() => setConfirmandoDesactivar(false)} />
              </View>
            </View>
          ) : (
            <TextLink title="Desactivar cuenta" tone="danger" onPress={() => setConfirmandoDesactivar(true)} />
          )}
        </>
      ) : null}
      <View style={{ height: spacing.xl }} />
      </ScrollView>
    </Screen>
  );
}

/**
 * Enlace con un jefe de `jefesTienda` (2026-12-07): los vendedores suelen
 * haber registrado ya a esta persona en sus visitas. Enlazarla junta en el
 * panel su cuenta con su ficha de jefe (contacto e historial de visitas).
 */
function EnlaceJefe({ vendedorId }: { vendedorId: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { vendedoresDisponibles, jefesTienda, actualizarVendedor, crearJefeTienda } = useTerrenoStore();
  const [eligiendo, setEligiendo] = useState(false);
  const cuenta = vendedoresDisponibles.find((v) => v.id === vendedorId);
  if (!cuenta?.tiendaId) return null;

  const enlazado = cuenta.jefeTiendaId ? jefesTienda.find((j) => j.id === cuenta.jefeTiendaId) : undefined;
  // Jefes de su tienda que no están enlazados a otra cuenta; primero los que
  // coinciden por correo o nombre.
  const ocupados = new Set(
    vendedoresDisponibles.filter((v) => v.id !== vendedorId && v.jefeTiendaId).map((v) => v.jefeTiendaId)
  );
  const normalizar = (s?: string) =>
    (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const coincide = (j: JefeTienda) =>
    (!!j.email && normalizar(j.email) === normalizar(cuenta.email)) ||
    (!cuenta.nombre.includes('@') && normalizar(j.nombre) === normalizar(cuenta.nombre));
  const candidatos = jefesTienda
    .filter((j) => j.tiendaId === cuenta.tiendaId && j.activo && !ocupados.has(j.id))
    .sort((a, b) => Number(coincide(b)) - Number(coincide(a)) || a.nombre.localeCompare(b.nombre));

  function enlazar(j: JefeTienda) {
    actualizarVendedor(vendedorId, { jefeTiendaId: j.id });
    setEligiendo(false);
    avisar(`Enlazada con ${j.nombre}`);
  }

  return (
    <>
      <Text style={styles.etiqueta}>Jefe de tienda</Text>
      {enlazado ? (
        <View style={styles.confirmarBloque}>
          <Pressable style={styles.selector} onPress={() => navigation.navigate('AdminJefeDetalle', { jefeId: enlazado.id })}>
            <Text style={styles.selectorTexto}>{enlazado.nombre}</Text>
            <Text style={styles.selectorAyuda}>
              {[enlazado.telefono, enlazado.email].filter(Boolean).join(' · ') || 'Sin contacto registrado'}
              {enlazado.activo ? '' : ' · dado de baja'} · Toca para ver su ficha.
            </Text>
          </Pressable>
          <TextLink
            title="Quitar enlace"
            tone="danger"
            onPress={() => {
              actualizarVendedor(vendedorId, { jefeTiendaId: '' });
              avisar('Enlace quitado');
            }}
          />
        </View>
      ) : !eligiendo ? (
        <View style={styles.confirmarBloque}>
          <Text style={styles.info}>
            Sin enlazar.{' '}
            {candidatos.some(coincide)
              ? `Puede ser ${candidatos.find(coincide)!.nombre}, que los vendedores ya registraron en esta tienda.`
              : 'Si los vendedores ya la registraron como jefe de esta tienda, enlázala para juntar su ficha con su cuenta.'}
          </Text>
          <TextLink title="Enlazar con un jefe de tienda" onPress={() => setEligiendo(true)} />
        </View>
      ) : (
        <View style={styles.confirmarBloque}>
          <View style={styles.lista}>
            {candidatos.map((j, i) => (
              <Pressable key={j.id} style={[styles.fila, i > 0 && styles.filaBorde]} onPress={() => enlazar(j)}>
                <View style={styles.filaTexto}>
                  <Text style={styles.tiendaNombre}>
                    {j.nombre}
                    {coincide(j) ? '  · coincide' : ''}
                  </Text>
                  <Text style={styles.tiendaComuna}>
                    {[j.telefono, j.email].filter(Boolean).join(' · ') || 'Sin contacto'}
                  </Text>
                </View>
              </Pressable>
            ))}
            <Pressable
              style={[styles.fila, candidatos.length > 0 && styles.filaBorde]}
              onPress={() =>
                enlazar(
                  crearJefeTienda(cuenta.tiendaId!, {
                    nombre: nombreVisible(cuenta),
                    telefono: cuenta.telefono,
                    email: cuenta.email,
                  })
                )
              }
            >
              <View style={styles.filaTexto}>
                <Text style={[styles.tiendaNombre, { color: colors.accent }]}>+ No está: registrarla como jefe nuevo</Text>
                <Text style={styles.tiendaComuna}>Con su nombre y correo de la cuenta</Text>
              </View>
            </Pressable>
          </View>
          <TextLink title="Cancelar" onPress={() => setEligiendo(false)} />
        </View>
      )}
    </>
  );
}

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
  aviso: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  avisoTexto: { fontSize: 14.5, color: colors.danger, fontWeight: '600' },
  selector: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: spacing.md, marginBottom: spacing.sm },
  selectorTexto: { fontSize: 15.5, color: colors.ink, fontWeight: '600' },
  selectorAyuda: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  filaBotones: { flexDirection: 'row', gap: spacing.sm },
  pill: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingVertical: 12, alignItems: 'center' },
  pillActiva: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillTexto: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  pillTextoActivo: { color: colors.accentInk },
  info: { fontSize: 14.5, color: colors.ink },
  vacio: { marginTop: spacing.sm, color: colors.inkFaint },
  lista: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
  },
  fila: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, minHeight: 56, gap: spacing.sm },
  filaBorde: { borderTopWidth: 1, borderTopColor: colors.border },
  filaTexto: { flex: 1, paddingVertical: spacing.sm },
  tiendaNombre: { fontSize: 15, fontWeight: '600', color: colors.ink },
  tiendaComuna: { fontSize: 13.5, color: colors.inkSoft, marginTop: 2 },
  confirmar: { flexDirection: 'row', gap: spacing.md },
  confirmarBloque: { gap: spacing.sm },
});
