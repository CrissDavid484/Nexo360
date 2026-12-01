/**
 * Sistema tipográfico y de superficies unificado para todos los módulos del Panel Admin Nexo360.
 * Sincronizado con frontend/src/design/tokens.js y compatible con Light + High-Contrast/Dark en index.css.
 */
export const ADMIN_THEME = {
  // Jerarquía tipográfica única across módulos
  pageKicker: 'text-[11px] font-bold uppercase tracking-wider text-slate-500',
  moduleTitle: 'text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#001B2E] leading-tight',
  moduleSubtitle: 'text-sm text-slate-600 font-normal leading-relaxed',
  sectionTitle: 'text-base sm:text-lg font-bold tracking-tight text-[#001B2E]',
  cardLabel: 'text-xs font-semibold text-slate-600',
  bodyText: 'text-sm text-slate-800',
  metaText: 'text-xs font-medium text-slate-500',
  kpiValue: 'text-3xl font-extrabold tracking-tight text-[#001B2E] tabular-nums',

  // Superficies y elevación uniformes (estética SaaS limpia con acento lateral en KPIs)
  cardSurface: 'bg-white rounded-xl border border-slate-200 p-5 sm:p-6',
  kpiCard: 'bg-white rounded-xl border border-slate-200 border-l-4 p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0',
  subSurface: 'bg-slate-50 border-l-2 border-slate-300 px-4 py-3',
  tableWrapper: 'overflow-x-auto bg-white border border-slate-200 rounded-xl',
  tableHeaderRow: 'bg-slate-50/80 border-b border-slate-200',
  tableHeaderCell: 'px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500',
  tableCell: 'px-4 py-3.5 text-sm text-slate-800 align-middle',

  // Controles e inputs con altura mínima accesible uniforme (42px)
  controlInput:
    'min-h-[42px] px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold transition-colors',
  filterPillBase:
    'min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold',
  filterPillActive: 'bg-[#001B2E] text-white border border-[#001B2E]',
  filterPillIdle: 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200',
  badgeBase: 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border',
};

export default ADMIN_THEME;
