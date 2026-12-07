import React from 'react';
import { Text } from 'react-native';
import { colors } from '../theme';
import { PuntoMapa } from './mapaTipos';

/** Versión nativa: el mapa solo existe en la web (ver MapaLeaflet.web.tsx). */
export default function MapaLeaflet(_: {
  puntos: PuntoMapa[];
  seleccionadoId?: string | null;
  onElegir: (id: string) => void;
  alto?: number;
}) {
  return <Text style={{ color: colors.inkSoft }}>El mapa solo está disponible en la versión web.</Text>;
}
