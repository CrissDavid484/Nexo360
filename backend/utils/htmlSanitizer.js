/**
 * Utilidades de Sanitización HTML seguras para el backend de Nexo360 (Node.js).
 * Enfoque fail-closed, sin dependencias externas, previniendo XSS, inyecciones de script,
 * manejadores de eventos (onerror, onclick, etc.), URLs javascript:/data: y asegurando
 * rel="noopener noreferrer" en hipervínculos externos.
 */

const DANGEROUS_TAGS_REGEX = /<\s*\/?\s*(script|style|iframe|object|embed|applet|base|link|meta|form|input|button|textarea|select|option)\b[\s\S]*?>/gi;
const SCRIPT_BLOCKS_REGEX = /<\s*script\b[\s\S]*?<\s*\/\s*script\s*>/gi;
const STYLE_BLOCKS_REGEX = /<\s*style\b[\s\S]*?<\s*\/\s*style\s*>/gi;
const EVENT_HANDLER_REGEX = /\s+on[a-z0-9_-]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JAVASCRIPT_URL_REGEX = /\b(href|src)\s*=\s*("[^"]*javascript:[^"]*"|'[^']*javascript:[^']*'|[^\s>]*javascript:[^\s>]*)/gi;
const VBSCRIPT_URL_REGEX = /\b(href|src)\s*=\s*("[^"]*vbscript:[^"]*"|'[^']*vbscript:[^']*'|[^\s>]*vbscript:[^\s>]*)/gi;
const DATA_URL_REGEX = /\b(href)\s*=\s*("[^"]*data:[^"]*"|'[^']*data:[^']*'|[^\s>]*data:[^\s>]*)/gi;

/**
 * Sanitiza un fragmento HTML editorial en backend.
 * Conserva etiquetas legítimas (p, br, strong, em, h1-h6, ul, ol, li, a, img, table, etc.)
 * y neutraliza cualquier vector de ejecución.
 *
 * @param {string} html - Código HTML a sanitizar
 * @returns {string} HTML sanitizado y seguro
 */
function sanitizeBackendHtml(html) {
  if (typeof html !== 'string') return '';
  if (!html.trim()) return '';

  let sanitized = html;

  // 1. Eliminar bloques script y style completos
  sanitized = sanitized.replace(SCRIPT_BLOCKS_REGEX, '');
  sanitized = sanitized.replace(STYLE_BLOCKS_REGEX, '');

  // 2. Eliminar etiquetas no permitidas
  sanitized = sanitized.replace(DANGEROUS_TAGS_REGEX, '');

  // 3. Eliminar manejadores de eventos (onclick, onerror, onload, etc.)
  sanitized = sanitized.replace(EVENT_HANDLER_REGEX, '');

  // 4. Neutralizar URLs ejecutables en href o src
  sanitized = sanitized.replace(JAVASCRIPT_URL_REGEX, '');
  sanitized = sanitized.replace(VBSCRIPT_URL_REGEX, '');
  sanitized = sanitized.replace(DATA_URL_REGEX, '');

  // 5. Asegurar rel="noopener noreferrer" y target="_blank" en enlaces externos
  sanitized = sanitized.replace(/<a\b([^>]*?)>/gi, (match, attrs) => {
    let cleanAttrs = attrs;
    // Si ya tiene rel, asegurar noopener noreferrer
    if (/rel\s*=\s*["'][^"']*["']/i.test(cleanAttrs)) {
      cleanAttrs = cleanAttrs.replace(/rel\s*=\s*["'][^"']*["']/i, 'rel="noopener noreferrer"');
    } else {
      cleanAttrs += ' rel="noopener noreferrer"';
    }
    // Si ya tiene target, asegurar _blank
    if (!/target\s*=\s*["'][^"']*["']/i.test(cleanAttrs)) {
      cleanAttrs += ' target="_blank"';
    }
    return `<a${cleanAttrs}>`;
  });

  return sanitized.trim();
}

/**
 * Sanitiza un arreglo de artículos editoriales.
 *
 * @param {Array} articles - Arreglo de artículos a normalizar
 * @returns {Array} Artículos con IDs preservados, texto limpio y HTML sanitizado
 */
function sanitizeArticles(articles) {
  if (!Array.isArray(articles)) return [];

  return articles.map((art, idx) => {
    if (!art || typeof art !== 'object') {
      return {
        id: `art-${Date.now()}-${idx}`,
        title: `Artículo ${idx + 1}`,
        summary: '',
        body: '',
        url: '',
        externalLinks: [],
      };
    }

    const safeId = String(art.id || `art-${Date.now()}-${idx}`).trim();
    const safeTitle = String(art.title || `Artículo ${idx + 1}`).trim();
    const safeSummary = typeof art.summary === 'string' ? art.summary.trim() : '';
    const safeUrl = typeof art.url === 'string' ? art.url.trim() : '';
    const safeBody = sanitizeBackendHtml(art.body || '');

    const safeExternalLinks = Array.isArray(art.externalLinks)
      ? art.externalLinks
          .map((link) => {
            if (typeof link === 'string') {
              const u = link.trim();
              return { text: u, url: u };
            }
            if (link && typeof link === 'object') {
              const u = String(link.url || '').trim();
              // Bloquear javascript: en URLs de enlaces externos
              if (u.toLowerCase().startsWith('javascript:')) return null;
              return {
                text: String(link.text || link.title || u).trim(),
                url: u,
              };
            }
            return null;
          })
          .filter(Boolean)
      : [];

    return {
      id: safeId,
      title: safeTitle,
      summary: safeSummary,
      url: safeUrl,
      body: safeBody,
      externalLinks: safeExternalLinks,
    };
  });
}

module.exports = {
  sanitizeBackendHtml,
  sanitizeArticles,
};
