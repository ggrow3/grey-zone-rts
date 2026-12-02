// Where the game runs. On the website the server is the page's own origin, so paths stay relative. In the desktop
// (Steam) app the page is local, so the server's address comes from the build (.env.desktop), and the map tiles,
// which are licensed for non-commercial use only, are left out.
export const API_BASE: string = import.meta.env.VITE_API_BASE || '';
export const DESKTOP: boolean = import.meta.env.VITE_TARGET === 'desktop';
/** a path on the game server: /api/... or /hubs/... */
export const server = (path: string) => API_BASE + path;
