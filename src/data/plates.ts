import { MovementId } from './poem';

export interface VisualPlate {
  id: MovementId;
  src: string;
  alt: string;
  /** Framing scale to cleanly bleed full-frame without border edges */
  imageClass: string;
  fallbackGradient: string;
}

export const VISUAL_PLATES: Record<MovementId, VisualPlate> = {
  wonder: {
    id: 'wonder',
    src: '/src/assets/images/plate_wonder_awakening_1797534446802.jpg',
    alt: 'Dark stone chamber illuminated by a quiet pale-gold shaft of light over black water',
    imageClass: 'object-cover object-center scale-105',
    fallbackGradient:
      'radial-gradient(ellipse at 56% 32%, rgba(200, 169, 110, 0.14) 0%, rgba(16, 15, 14, 0.92) 55%, #070708 100%)',
  },
  unease: {
    id: 'unease',
    src: '/src/assets/images/plate_unease_monolith_1797534446581.jpg',
    alt: 'Dark stone monolith emerging from mist and still water beneath overcast charcoal clouds',
    imageClass: 'object-cover object-center scale-105',
    fallbackGradient:
      'radial-gradient(ellipse at 50% 45%, rgba(120, 126, 134, 0.14) 0%, rgba(12, 13, 15, 0.94) 55%, #070708 100%)',
  },
  dread: {
    id: 'dread',
    src: '/src/assets/images/plate_dread_eclipse_1797534449578.jpg',
    alt: 'Pale bronze solar eclipse veiled in heavy dark storm clouds above a barren obsidian horizon',
    // Zoomed cleanly inside the gallery mat so only the dark eclipse and horizon fill the viewport
    imageClass: 'object-cover object-center scale-[1.74]',
    fallbackGradient:
      'radial-gradient(ellipse at 48% 36%, rgba(182, 134, 82, 0.12) 0%, rgba(10, 9, 10, 0.96) 52%, #070708 100%)',
  },
};
