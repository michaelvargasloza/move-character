export interface LandscapeOption {
  id: string;
  label: string;
  icon: string;
  /** Ruta relativa desde `public/` (ej. `assets/landscapes/windows_xp.png`), o `null` para fondo oscuro de estudio */
  assetUrl: string | null;
  /**
   * Encuadre vertical del fondo al aplicar `cover` (0 = anclado arriba, 0.5 = centrado, 1 = anclado al suelo inferior).
   * Permite elevar o bajar el paisaje sin mover la posición fija de Leo en pantalla.
   */
  verticalAlign?: number;
}

/**
 * Registro central de paisajes de fondo para el escenario de Leo el Tilcayo.
 * Para agregar un nuevo paisaje:
 * 1. Copia tu imagen Full HD / 4K (.png, .jpg o .webp) dentro de `public/assets/landscapes/`.
 * 2. Añade una nueva entrada a este arreglo.
 */
export const LEO_LANDSCAPES: ReadonlyArray<LandscapeOption> = [
  {
    id: 'none',
    label: 'Estudio Oscuro (Sin paisaje)',
    icon: '🌌',
    assetUrl: null,
    verticalAlign: 0.5
  },
  {
    id: 'windows-xp',
    label: 'Windows XP',
    icon: '🏞️',
    assetUrl: 'assets/landscapes/windows_xp.png',
    verticalAlign: 0.55
  },
  {
    id: 'yungas',
    label: 'Yungas de Bolivia',
    icon: '🌿',
    assetUrl: 'assets/landscapes/yungas.png',
    verticalAlign: 1.0
  },
  {
    id: 'uyuni',
    label: 'Salar de Uyuni',
    icon: '🏔️',
    assetUrl: 'assets/landscapes/uyuni.png',
    verticalAlign: 0.55
  },
  {
    id: 'cristo-redentor',
    label: 'Cristo Redentor',
    icon: '⛪',
    assetUrl: 'assets/landscapes/cristo_redentor.png',
    verticalAlign: 0.72
  },
  {
    id: 'plaza-24-septiembre',
    label: 'Plaza 24 de Septiembre',
    icon: '🏛️',
    assetUrl: 'assets/landscapes/plaza_24_septiembre.png',
    verticalAlign: 0.72
  },
  {
    id: 'illimani',
    label: 'Nevado Illimani',
    icon: '🏔️',
    assetUrl: 'assets/landscapes/illimani.png',
    verticalAlign: 0.5
  }
];
