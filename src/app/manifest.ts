import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "The Captain's Captain",
    short_name: 'Captain',
    start_url: '/',
    display: 'standalone',
    background_color: '#f4f6f5',
    theme_color: '#1f5d3a',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
