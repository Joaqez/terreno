import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useEffect, useRef } from 'react';
import { PuntoMapa } from './mapaTipos';

/**
 * Mapa de OpenStreetMap con Leaflet (solo web; la app es PWA). Gratis y sin
 * clave. Cada tienda es un círculo de color; "hueco" = coordenadas por
 * confirmar (aproximadas). Al tocar uno avisa con `onElegir`.
 */
export default function MapaLeaflet({
  puntos,
  seleccionadoId,
  onElegir,
  alto = 420,
}: {
  puntos: PuntoMapa[];
  seleccionadoId?: string | null;
  onElegir: (id: string) => void;
  alto?: number;
}) {
  const contenedor = useRef<HTMLDivElement | null>(null);
  const mapa = useRef<L.Map | null>(null);
  const capa = useRef<L.LayerGroup | null>(null);
  const encuadre = useRef('');
  const onElegirRef = useRef(onElegir);
  onElegirRef.current = onElegir;

  useEffect(() => {
    if (!contenedor.current) return;
    const m = L.map(contenedor.current, {
      zoomControl: true,
      attributionControl: true,
      // La rueda baja la página; el zoom va con + / −, doble clic o pellizco.
      scrollWheelZoom: false,
    }).setView([-33.45, -70.65], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    capa.current = L.layerGroup().addTo(m);
    mapa.current = m;
    // El contenedor puede tomar su tamaño después de montarse.
    const t = setTimeout(() => m.invalidateSize(), 200);
    return () => {
      clearTimeout(t);
      m.remove();
      mapa.current = null;
    };
  }, []);

  useEffect(() => {
    const m = mapa.current;
    const g = capa.current;
    if (!m || !g) return;
    g.clearLayers();
    for (const p of puntos) {
      const elegido = p.id === seleccionadoId;
      L.circleMarker([p.lat, p.lng], {
        radius: elegido ? 11 : 7,
        color: elegido ? '#17231F' : p.color,
        weight: elegido ? 3 : 2,
        fillColor: p.color,
        fillOpacity: p.hueco ? 0.15 : 0.85,
        dashArray: p.hueco ? '3 3' : undefined,
      })
        .bindTooltip(p.titulo)
        .on('click', () => onElegirRef.current(p.id))
        .addTo(g);
    }
    // Reencuadra solo si cambió el conjunto de tiendas (no al elegir una).
    const clave = puntos.map((p) => p.id).join(',');
    if (clave !== encuadre.current && puntos.length) {
      encuadre.current = clave;
      m.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lng] as [number, number])), { padding: [24, 24], maxZoom: 15 });
    }
  }, [puntos, seleccionadoId]);

  return (
    <div
      ref={contenedor}
      style={{ height: alto, width: '100%', borderRadius: 12, overflow: 'hidden', border: '1px solid #DCE3E0', zIndex: 0 }}
    />
  );
}
