import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { avisar } from '../lib/avisos';
import { nombreVisible, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import SelectorTienda from '../components/SelectorTienda';
import { SolicitudAcceso, Vendedor } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminVendedores'>;

export default function AdminVendedoresScreen({ navigation }: Props) {
  const { vendedoresDisponibles, cargarVendedores, tiendas, solicitudesAcceso } = useTerrenoStore();
  const [verRechazadas, setVerRechazadas] = useState(false);

  useEffect(() => {
    cargarVendedores();
  }, [cargarVendedores]);

  const pendientes = solicitudesAcceso.filter((s) => s.estado === 'pendiente');
  const rechazadas = solicitudesAcceso.filter((s) => s.estado === 'rechazada');

  // Solicitudes de acceso (2026-12-07): quien se crea una cuenta queda
  // pendiente hasta que un supervisor la aprueba aquí.
  const encabezado = (
    <>
      <Text style={styles.etiqueta}>Solicitudes de acceso ({pendientes.length})</Text>
      {pendientes.length === 0 ? (
        <Text style={styles.vacio}>No hay solicitudes pendientes.</Text>
      ) : (
        pendientes.map((s) => <FilaSolicitud key={s.id} solicitud={s} />)
      )}
      {rechazadas.length > 0 ? (
        <View style={{ marginTop: spacing.sm }}>
          <TextLink
            title={verRechazadas ? `Ocultar rechazadas (${rechazadas.length})` : `Ver rechazadas (${rechazadas.length})`}
            onPress={() => setVerRechazadas((v) => !v)}
          />
          {verRechazadas ? rechazadas.map((s) => <FilaSolicitud key={s.id} solicitud={s} />) : null}
        </View>
      ) : null}
    </>
  );

  // Equipo Brand On primero; después las personas de tiendas (E1), cada
  // grupo con su encabezado. Las cuentas desactivadas van al final de su grupo.
  const porNombre = (a: Vendedor, b: Vendedor) =>
    Number(a.activo === false) - Number(b.activo === false) || a.nombre.localeCompare(b.nombre);
  const internos = vendedoresDisponibles.filter((v) => v.rol !== 'externo').sort(porNombre);
  const externos = vendedoresDisponibles.filter((v) => v.rol === 'externo').sort(porNombre);
  const filas: (Vendedor | { encabezado: string })[] = [
    { encabezado: `Equipo Brand On (${internos.length})` },
    ...internos,
    ...(externos.length ? [{ encabezado: `Personas de tiendas (${externos.length})` }, ...externos] : []),
  ];

  return (
    <Screen>
      <Title>Vendedores</Title>
      <Subtitle>Cuentas y solicitudes de acceso</Subtitle>

      <FlatList
        data={filas}
        keyExtractor={(f) => ('encabezado' in f ? f.encabezado : f.id)}
        ListHeaderComponent={encabezado}
        renderItem={({ item }) => {
          if ('encabezado' in item) return <Text style={styles.etiqueta}>{item.encabezado}</Text>;
          const esExterno = item.rol === 'externo';
          const tiendasAsignadas = tiendas.filter((t) => t.vendedorAsignadoId === item.id).length;
          const suTienda = tiendas.find((t) => t.id === item.tiendaId);
          return (
            <Pressable
              style={[styles.fila, item.activo === false && { opacity: 0.55 }]}
              onPress={() => navigation.navigate('AdminVendedorDetalle', { vendedorId: item.id })}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.nombre}>{nombreVisible(item)}</Text>
                <Text style={styles.email}>{item.email}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4, maxWidth: '45%' }}>
                <Badge tone={item.activo === false ? 'danger' : item.rol === 'supervisor' ? 'accent' : 'neutral'}>
                  {item.activo === false ? 'Desactivada' : esExterno ? 'Tienda' : item.rol === 'supervisor' ? 'Supervisor' : 'Vendedor'}
                </Badge>
                <Text style={styles.meta} numberOfLines={1}>
                  {esExterno
                    ? (suTienda?.nombre ?? item.tiendaId)
                    : `${tiendasAsignadas} tiendas · ${item.minimoDiario === -1 ? 'sin meta' : `meta ${item.minimoDiario > 0 ? item.minimoDiario : tiendasAsignadas}`}`}
                </Text>
              </View>
            </Pressable>
          );
        }}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </Screen>
  );
}

function FilaSolicitud({ solicitud: s }: { solicitud: SolicitudAcceso }) {
  const { aprobarSolicitud, rechazarSolicitud } = useTerrenoStore();
  // Aprobar como supervisor y rechazar piden una segunda confirmación.
  const [confirmando, setConfirmando] = useState<'supervisor' | 'rechazar' | 'corregir' | null>(null);
  const [eligiendoTienda, setEligiendoTienda] = useState(false);
  const fecha = new Date(s.creadaEn).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  const esDeTienda = s.tipo === 'tienda';

  function aprobar(rol: 'vendedor' | 'supervisor') {
    aprobarSolicitud(s, rol);
    avisar(`${s.nombre} quedó habilitado como ${rol}`);
  }

  return (
    <View style={styles.solicitud}>
      <SelectorTienda
        visible={eligiendoTienda}
        titulo={`¿En qué tienda trabaja ${s.nombre}?`}
        onCerrar={() => setEligiendoTienda(false)}
        onElegir={(t) => {
          aprobarSolicitud(s, 'externo', t.id);
          setEligiendoTienda(false);
          avisar(`${s.nombre} quedó habilitado en ${t.nombre}`);
        }}
      />
      <Text style={styles.nombre}>{s.nombre}</Text>
      <Text style={styles.email}>
        {s.email} · {fecha}
      </Text>
      <Text style={styles.donde}>{esDeTienda ? `Trabaja en una tienda: ${s.tiendaTexto}` : 'Dice trabajar en Brand On'}</Text>
      {s.estado === 'rechazada' ? <Text style={styles.meta}>Rechazada</Text> : null}

      {confirmando === 'supervisor' ? (
        <View style={styles.acciones}>
          <Text style={styles.pregunta}>¿Supervisor? Podrá ver y cambiar todo.</Text>
          <TextLink title="Sí, supervisor" onPress={() => aprobar('supervisor')} />
          <TextLink title="No" onPress={() => setConfirmando(null)} />
        </View>
      ) : confirmando === 'rechazar' ? (
        <View style={styles.acciones}>
          <Text style={styles.pregunta}>¿Rechazar esta solicitud?</Text>
          <TextLink
            title="Sí, rechazar"
            tone="danger"
            onPress={() => {
              rechazarSolicitud(s);
              setConfirmando(null);
              avisar('Solicitud rechazada');
            }}
          />
          <TextLink title="No" onPress={() => setConfirmando(null)} />
        </View>
      ) : confirmando === 'corregir' ? (
        <View style={styles.acciones}>
          <Text style={styles.pregunta}>¿Es de Brand On? Como vendedor verá todas las tiendas y visitas.</Text>
          <TextLink title="Sí, aprobar como vendedor" onPress={() => aprobar('vendedor')} />
          <TextLink title="No" onPress={() => setConfirmando(null)} />
        </View>
      ) : esDeTienda ? (
        // Persona de tienda (E1): se aprueba eligiendo su tienda y solo verá
        // esa. Si marcó "En una tienda" por error, el supervisor lo corrige.
        <View style={styles.acciones}>
          <TextLink title="Aprobar y elegir su tienda" onPress={() => setEligiendoTienda(true)} />
          <TextLink title="Es de Brand On: aprobar como vendedor" onPress={() => setConfirmando('corregir')} />
          {s.estado === 'pendiente' ? <TextLink title="Rechazar" tone="danger" onPress={() => setConfirmando('rechazar')} /> : null}
        </View>
      ) : (
        <View style={styles.acciones}>
          <TextLink title="Aprobar como vendedor" onPress={() => aprobar('vendedor')} />
          <TextLink title="Como supervisor" onPress={() => setConfirmando('supervisor')} />
          {s.estado === 'pendiente' ? <TextLink title="Rechazar" tone="danger" onPress={() => setConfirmando('rechazar')} /> : null}
        </View>
      )}
    </View>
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
  vacio: { fontSize: 14.5, color: colors.inkFaint },
  solicitud: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  donde: { fontSize: 14, color: colors.ink, marginTop: 4 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.lg, marginTop: spacing.sm },
  pregunta: { fontSize: 14, color: colors.ink, flexBasis: '100%' },
  fila: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  nombre: { fontSize: 15, fontWeight: '600', color: colors.ink },
  email: { fontSize: 13.5, color: colors.inkSoft, marginTop: 1 },
  meta: { fontSize: 12.5, color: colors.inkFaint },
});
