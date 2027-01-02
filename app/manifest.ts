import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TutorCraft AI',
    short_name: 'TutorCraft',
    description: 'Gamified English battles for tutors and students',
    start_url: '/student',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0B131A',
    theme_color: '#0B131A',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  };
}
