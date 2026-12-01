import React, { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';

const QUICK_FILTERS = [
  { label: 'Inclusión y apoyos', query: 'apoyos' },
  { label: 'Justificar inasistencia', query: 'inasistencia' },
  { label: 'Certificado de notas', query: 'certificado de notas' },
  { label: 'Toma de ramos', query: 'inscripción de asignaturas' },
  { label: 'Estudiante cuidador', query: 'cuidador' },
  { label: 'Gratuidad y CAE', query: 'gratuidad' },
  { label: 'Revalidar o perder TNE', query: 'TNE' },
  { label: 'Clave, MFA, AVA y WiFi', query: 'MFA' },
  { label: 'Contrato de continuidad', query: 'contrato de continuidad' },
];

/**
 * Buscador Principal del Centro de Ayuda (Duoc UC - Sede Alameda)
 * Patrón Spotlight / Command inspirado en Beam Search (21st.dev).
 */
export const SearchBar = ({
  searchTerm,
  onSearchChange,
  resultsCount,
  matchedSectionsCount = 0,
  matchedArticlesCount = 0,
}) => {
  const { announce, getVoiceProps } = useAccessibility();
  const inputRef = useRef(null);

  useEffect(() => {
    const handleGlobalKeyDown = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const active = document.activeElement;
      const tag = active?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        active?.isContentEditable
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleClear = () => {
    onSearchChange('');
    announce('Búsqueda limpiada. Mostrando todas las categorías.');
    inputRef.current?.focus();
  };

  const handleChipClick = (chip) => {
    const isSame = searchTerm.toLowerCase() === chip.query.toLowerCase();
    const nextValue = isSame ? '' : chip.query;
    onSearchChange(nextValue);
    if (nextValue) {
      announce(`Buscando: ${chip.label}.`);
    } else {
      announce('Filtro desactivado. Mostrando todo el contenido.');
    }
  };

  return (
    <search
      role="search"
      aria-label="Buscar trámites, beneficios o respuestas en el Centro de Ayuda Duoc UC - Sede Alameda"
      className="w-full"
    >
      <label htmlFor="dashboard-search" className="sr-only">
        Buscar trámites, dudas o servicios estudiantiles en Duoc UC Sede Alameda
      </label>

      {/* Campo de búsqueda principal estilo Spotlight / Command sobre Hero oscuro */}
      <div className="nexo-spotlight-beam relative flex items-center group rounded-2xl bg-white text-slate-900 border border-white/20 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.2)] focus-within:ring-2 focus-within:ring-[#FFB800] focus-within:border-[#FFB800] overflow-hidden transition-all duration-200 motion-reduce:transition-none">
        <div
          className="pl-4 sm:pl-5 pointer-events-none text-[#002B49] group-focus-within:text-[#001B2E] transition-colors flex items-center shrink-0"
          aria-hidden="true"
        >
          <Search className="w-5 h-5" />
        </div>

        <input
          ref={inputRef}
          id="dashboard-search"
          type="text"
          role="searchbox"
          autoComplete="off"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && searchTerm) {
              e.preventDefault();
              handleClear();
            }
          }}
          placeholder="Busca un trámite, certificado o ayuda..."
          {...getVoiceProps(
            `Buscador de trámites Sede Alameda${searchTerm ? `, texto actual: ${searchTerm}` : ', escribe para buscar'}`
          )}
          className="nexo-search-input w-full min-h-[54px] sm:min-h-[60px] px-3 sm:px-4 py-3.5 sm:py-4 border-0 outline-none ring-0 bg-transparent text-slate-900 text-sm sm:text-base lg:text-lg font-medium placeholder:text-xs sm:placeholder:text-base placeholder:text-slate-500 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-ms-clear]:hidden [&::-ms-reveal]:hidden"
        />

        {searchTerm ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Limpiar búsqueda"
            {...getVoiceProps('Limpiar búsqueda')}
            className="mr-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-600 hover:text-[#001B2E] hover:bg-slate-100 rounded-xl transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800] shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            title="Presiona / para buscar"
            className="hidden sm:inline-flex items-center px-2 py-1 mr-3.5 font-mono text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200/90 rounded-lg shrink-0 select-none"
          >
            /
          </kbd>
        )}
      </div>

      {/* Sugerencias rápidas estilizadas para Hero azul marino */}
      <div className="nexo-dock mt-4 flex flex-wrap items-center gap-2">
        <span
          {...getVoiceProps('Temas frecuentes')}
          className="text-xs font-semibold text-slate-200 mr-1.5"
        >
          Temas frecuentes:
        </span>
        {QUICK_FILTERS.map((chip) => {
          const isActive = searchTerm.toLowerCase() === chip.query.toLowerCase();
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => handleChipClick(chip)}
              aria-pressed={isActive}
              {...getVoiceProps(
                `Tema frecuente: ${chip.label}${isActive ? ', filtro activo' : ''}`
              )}
              className={`nexo-dock-item min-h-[40px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg border transition-all duration-180 motion-reduce:transition-none active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800] ${
                isActive
                  ? 'bg-[#FFB800] text-[#001B2E] border-[#FFB800] font-bold shadow-xs'
                  : 'bg-white/10 text-white border-white/15 hover:bg-[#FFB800] hover:text-[#001B2E] hover:border-[#FFB800]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Estado de resultados para Hero azul marino */}
      {searchTerm && (
        <div
          className="mt-4 px-4 py-2.5 bg-white/10 border border-white/15 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-slate-100"
          aria-live="polite"
        >
          <span
            {...getVoiceProps(
              `Mostrando ${matchedSectionsCount} trámites, ${matchedArticlesCount} guías y ${resultsCount} categorías para ${searchTerm}`
            )}
          >
            Mostrando <strong className="font-mono text-[#FFB800]">{matchedSectionsCount}</strong>{' '}
            {matchedSectionsCount === 1 ? 'trámite' : 'trámites'},{' '}
            <strong className="font-mono text-[#FFB800]">{matchedArticlesCount}</strong>{' '}
            {matchedArticlesCount === 1 ? 'guía' : 'guías'} y{' '}
            <strong className="font-mono text-[#FFB800]">{resultsCount}</strong>{' '}
            {resultsCount === 1 ? 'categoría' : 'categorías'} para{' '}
            <strong className="text-white">&ldquo;{searchTerm}&rdquo;</strong>
          </span>
          <button
            type="button"
            onClick={handleClear}
            {...getVoiceProps('Limpiar filtro de búsqueda')}
            className="text-[#FFB800] hover:underline font-semibold px-1.5 py-0.5 rounded cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800]"
          >
            Limpiar filtro
          </button>
        </div>
      )}
    </search>
  );
};
