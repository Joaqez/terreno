export type RootStackParamList = {
  Login: undefined;
  Home: undefined;
  Ruta: undefined;
  NuevaVisita: undefined;
  TipoVisita: { tiendaId: string };
  Pedido: { tiendaId: string };
  FotoAntes: { tiendaId: string };
  Inventario: { tiendaId: string };
  JefeTienda: { tiendaId: string };
  Checklist: { tiendaId: string; tipo: 'venta' | 'mantencion' };
  FotoDespues: { tiendaId: string; tipo: 'venta' | 'mantencion' };
  Observaciones: { tiendaId: string; tipo: 'venta' | 'mantencion' };
  VisitaRegistrada: { tiendaId: string };
  CierreDia: undefined;
  ResumenDia: undefined;
  AdminTiendas: undefined;
  AdminTiendaDetalle: { tiendaId: string };
  AdminVendedores: undefined;
  AdminVendedorDetalle: { vendedorId: string };
  AdminVisitas: undefined;
  AdminVisitaDetalle: { visitaId: string };
  AdminJefes: undefined;
  AdminJefeDetalle: { jefeId: string };
  AdminChecklist: undefined;
  // Panel: reportes de las personas de tienda (E3)
  AdminReportes: undefined;
  AdminReporteDetalle: { reporteId: string };
  // Incidencias (E5): las usan la tienda y Brand On
  Incidencias: undefined;
  IncidenciaNueva: undefined;
  IncidenciaDetalle: { incidenciaId: string };
  // Tablero de gestión de tiendas (E7)
  AdminGestion: undefined;
  AdminGaleria: undefined;
  AdminMapa: { vista?: 'visitas' | 'reportes' } | undefined;
  AdminProductos: undefined;
  // Biblioteca y capacitaciones (E6)
  AdminBiblioteca: undefined;
  AdminContenido: { contenidoId?: string };
  Biblioteca: { seccion: 'capacitaciones' | 'manuales' };
  Contenido: { contenidoId: string };
  Cuestionario: { contenidoId: string };
  // Objetivos de las tiendas (E4)
  AdminObjetivos: undefined;
  MisObjetivos: undefined;
  // Persona de tienda (perfil externo): reporte de tienda (E2)
  ReporteStock: undefined;
  ReporteExhibidor: undefined;
  ReporteFotos: undefined;
  ReporteEnviar: undefined;
  ReporteEnviado: undefined;
  MisReportes: undefined;
  TiendasRegion: undefined;
  ObservacionRegion: { tiendaId: string };
};
