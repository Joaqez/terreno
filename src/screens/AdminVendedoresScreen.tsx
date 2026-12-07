import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Screen, Subtitle, TextLink, Title } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { avisar } from '../lib/avisos';
import { nombreVisible, useTerrenoStore } from '../lib/store';
import { RootStackParamList } from '../navigation/types';
import { SolicitudAcceso } from '../types';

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
      <Text style={styles.etiqueta}>Cuentas habilitadas ({vendedoresDisponibles.length})</Text>
    </>
  );

  return (
    <Screen>
      <Title>Vendedores</Title>
      <Subtitle>Cuentas y solicitudes de acceso</Subtitle>

      <FlatList
        data={[...vendedoresDisponibles].sort((a, b) => a.nombre.localeCompare(b.nombre))}
        keyExtractor={(v) => v.id}
        ListHeaderComponent={encabezado}
        renderItem={({ item }) => {
          const tiendasAsignadas = tiendas.filter((t) => t.vendedorAsignadoId === item.id).length;
          return (
            <Pressable style={styles.fila} onPress={() => navigation.navigate('AdminVendedorDetalle', { vendedorId: item.id })}>
              <View style={{ flex: 1 }}>
                <Text style={styles.nombre}>{nombreVisible(item)}</Text>
                <Text style={styles.email}>{item.email}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Badge tone={item.rol === 'supervisor' ? 'accent' : 'neutral'}>
                  {item.rol === 'supervisor' ? 'Supervisor' : 'Vendedor'}
                </Badge>
                <Text style={styles.meta}>
                  {tiendasAsignadas} tiendas · meta {item.minimoDiario > 0 ? item.minimoDiario : tiendasAsignadas}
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
  const fecha = new Date(s.creadaEn).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  const esDeTienda = s.tipo === 'tienda';

  function aprobar(rol: 'vendedor' | 'supervisor') {
    aprobarSolicitud(s, rol);
    avisar(`${s.nombre} quedó habilitado como ${rol}`);
  }

  return (
    <View style={styles.solicitud}>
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
        // El perfil de tienda (externo) llega en E1: hasta entonces no se le
        // puede dar acceso, porque como vendedor vería todo. Si marcó "En una
        // tienda" por error, el supervisor lo corrige (2026-12-07).
        <View style={styles.acciones}>
          <Text style={styles.pregunta}>Se podrá aprobar cuando exista el perfil de tienda.</Text>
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
