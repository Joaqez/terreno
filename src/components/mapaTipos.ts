/** Una tienda en el mapa (MapaLeaflet). */
export interface PuntoMapa {
  id: string;
  lat: number;
  lng: number;
  color: string;
  /** true = coordenadas por confirmar: se dibuja hueco. */
  hueco?: boolean;
  titulo: string;
}
