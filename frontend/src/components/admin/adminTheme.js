/**
 * Sistema tipográfico y de superficies unificado para todos los módulos del Panel Admin Nexo360.
 * Sincronizado con frontend/src/design/tokens.js y compatible con Light + High-Contrast/Dark en index.css.
 */
export const ADMIN_THEME = {
  // Jerarquía tipográfica única across módulos
  moduleTitle: 'text-xl font-bold tracking-tight text-slate-900',
  moduleSubtitle: 'text-sm text-slate-600 font-normal leading-relaxed',
  sectionTitle: 'text-base font-bold tracking-tight text-slate-900',
  cardLabel: 'text-xs font-semibold text-slate-600',
  bodyText: 'text-sm text-slate-800',
  metaText: 'text-xs font-medium text-slate-500',
  kpiValue: 'text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums',

  // Superficies y elevación uniformes (estética plana limpia)
  cardSurface: 'pb-5 border-b border-slate-200',
  subSurface: 'bg-slate-50 border-l-2 border-slate-300 px-4 py-3',
  tableWrapper: 'overflow-x-auto border border-slate-200 rounded-lg bg-white',
  tableHeaderRow: 'bg-slate-50 border-b border-slate-200',
  tableHeaderCell: 'px-4 py-3 text-left text-xs font-semibold text-slate-600',
  tableCell: 'px-4 py-3 text-sm text-slate-800',

  // Controles e inputs con altura mínima accesible uniforme (42px)
  controlInput:
    'min-h-[42px] px-3.5 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-sm font-medium text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold transition-colors',
  filterPillBase:
    'min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold',
  filterPillActive: 'bg-brand-navy text-white border border-brand-navy',
  filterPillIdle: 'bg-white text-neutral-700 hover:bg-neutral-50 border border-neutral-200',
  badgeBase: 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border',
};

export default ADMIN_THEME;
