const CSP_CONTENT =
  "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; img-src * data:; font-src https://fonts.gstatic.com";

/**
 * Injects fill values into data-fill-key slots in the slide HTML.
 * Also prepends a CSP <meta> tag into <head> if not already present.
 *
 * @param {string} slideHtml  — raw HTML string from template_sections.slide_html
 * @param {Object} inputs     — { [fieldKey]: value } from section_fills.inputs
 * @returns {string}          — HTML string ready for iframe srcdoc
 */
export function injectFills(slideHtml, inputs = {}) {
  if (!slideHtml) return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(slideHtml, 'text/html');

  // Prepend CSP meta to <head>
  if (!doc.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
    const meta = doc.createElement('meta');
    meta.setAttribute('http-equiv', 'Content-Security-Policy');
    meta.setAttribute('content', CSP_CONTENT);
    doc.head.prepend(meta);
  }

  // Viewport: tell the browser the slide is 1280px wide so it scales to fit the iframe
  if (!doc.querySelector('meta[name="viewport"]')) {
    const vp = doc.createElement('meta');
    vp.name = 'viewport';
    vp.content = 'width=1280, initial-scale=1';
    doc.head.prepend(vp);
  }

  // Strip default body margin/padding and prevent scrollbars
  const noScroll = doc.createElement('style');
  noScroll.textContent = 'html,body{margin:0!important;padding:0!important;overflow:hidden!important;}';
  doc.head.appendChild(noScroll);

  // Inject fill values into data-fill-key slots
  for (const [key, value] of Object.entries(inputs)) {
    if (!value) continue;
    // Validate key is a safe snake_case identifier to prevent selector injection
    if (!/^[a-z][a-z0-9_]*$/.test(key)) continue;
    const el = doc.querySelector(`[data-fill-key="${key}"]`);
    if (!el) continue;
    if (el.tagName === 'IMG') {
      el.setAttribute('src', value);
    } else {
      el.textContent = value;
    }
  }

  return doc.documentElement.outerHTML;
}
