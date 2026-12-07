import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, Screen } from '../components/ui';
import { RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ReporteEnviado'>;

/** Confirmación del reporte de tienda (E2). */
export default function ReporteEnviadoScreen({ navigation }: Props) {
  return (
    <Screen>
      <View style={styles.centro}>
        <Ionicons name="checkmark-circle" size={72} color={colors.success} />
        <Text style={styles.titulo}>¡Reporte enviado!</Text>
        <Text style={styles.texto}>
          Brand On lo va a revisar. Si estás sin señal, se envía solo apenas vuelva: no cierres sesión.
        </Text>
      </View>
      <PrimaryButton title="Volver al inicio" onPress={() => navigation.navigate('Home')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  titulo: { fontSize: 22, fontWeight: '700', color: colors.ink, marginTop: spacing.md },
  texto: { fontSize: 15.5, color: colors.inkSoft, textAlign: 'center', marginTop: spacing.sm, lineHeight: 22, maxWidth: 380 },
});
