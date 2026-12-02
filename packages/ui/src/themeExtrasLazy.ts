// The theme's extras are fetched on first use: the part that imports them statically stays small.
export const loadThemeExtras = () => import('./themeExtras')
