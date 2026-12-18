/** Address of the gallery server (the Cloudflare Worker), ending in /api. Empty = offline mode with sample dances. */
export const API_BASE: string = import.meta.env.VITE_API_BASE ?? 'https://ddr-gallery.lennyjohnson291.workers.dev/api'
