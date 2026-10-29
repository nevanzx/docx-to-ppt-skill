'use strict';

const DISPLAY_ROLES = ['title', 'section', 'sectionNum', 'headline', 'cardHeadline', 'numeral', 'bigNumeral'];
const CONDENSED_ROLES = ['eyebrow', 'footer', 'meta', 'label'];

function upper(text, on) {
  return on === false ? String(text) : String(text).toUpperCase();
}

function luminance(hex) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return -1;
  const to = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(to(0)) + 0.7152 * lin(to(2)) + 0.0722 * lin(to(4));
}

function contrastRatio(a, b) {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

function contrastInk(theme, hex) {
  const colors = (theme && theme.colors) || {};
  const fallback = colors.text || '0A0A0A';
  const fillL = luminance(hex);
  if (fillL < 0) return fallback;

  // Search every theme ink/paper/ink-like value plus the full palette. Restricting
  // to text/paper alone can pick a light ink for a light fill (e.g. signal's
  // paper F0ECE3 vs text E2DCD0), so take the highest-contrast candidate instead.
  const candidates = [colors.text, colors.paper, colors.ink];
  for (const value of Object.values(colors.palette || {})) candidates.push(value);

  let best = null;
  let bestRatio = -1;
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const value = candidate.replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) continue;
    const ratio = contrastRatio(fillL, luminance(value));
    if (ratio > bestRatio) {
      best = value;
      bestRatio = ratio;
    }
  }

  // Last-resort legibility guard. This is intentionally not a theme token: if no
  // candidate clears 3:1, black is the safest ink regardless of theme intent.
  if (best === null || bestRatio < 3.0) return '0A0A0A';
  return best;
}

function paletteColor(theme, preferred, index = 0) {
  const palette = theme.colors && theme.colors.palette;
  if (palette && palette[preferred]) return palette[preferred];
  return accentAt(theme, index).fill;
}

function paletteInk(theme, preferred, index = 0) {
  const palette = theme.colors.palette || {};
  const fill = paletteColor(theme, preferred, index);
  // Resolve the ink against the exact fill used for this index, so index-aware
  // fills and their inks always correspond even when the palette key is absent.
  const resolved = palette[preferred] ? preferred : accentAt(theme, index).key;
  return (theme.colors.paletteInk && theme.colors.paletteInk[resolved]) || contrastInk(theme, fill);
}

function accentAt(theme, i) {
  const keys = (theme.chrome && theme.chrome.accentCycle) || [];
  if (keys.length === 0) {
    const fill = theme.colors.accent;
    return { key: 'accent', fill, ink: contrastInk(theme, fill) };
  }
  const key = keys[i % keys.length];
  const fill = (theme.colors.palette && theme.colors.palette[key]) || theme.colors.accent;
  return {
    key,
    fill,
    ink: (theme.colors.paletteInk && theme.colors.paletteInk[key]) || contrastInk(theme, fill)
  };
}

function faceFor(theme, role, size) {
  if (CONDENSED_ROLES.includes(role)) return theme.fonts.condensed.face;
  if (DISPLAY_ROLES.includes(role)) {
    if (size && size < 14) return theme.fonts.condensed.face;
    return theme.fonts.display.face;
  }
  return theme.fonts.body.face;
}

function drawChrome(sl, pres, theme, ctx) {
  const C = theme.colors;
  const T = theme.type;
  const m = theme.chrome.margins;
  const { slideW, slideH, eyebrow, meta, deckTitle } = ctx;

  if (eyebrow) {
    sl.addText(upper(eyebrow, T.eyebrow.upper), {
      x: m.x, y: m.top, w: slideW - 2 * m.x - 3.4, h: 0.24,
      fontFace: theme.fonts.condensed.face, fontSize: T.eyebrow.size, bold: true,
      color: paletteColor(theme, 'orange'),
      charSpacing: T.eyebrow.charSpacing, valign: 'middle', margin: 0
    });
  }
  if (meta) {
    sl.addText(upper(meta, T.eyebrow.upper), {
      x: slideW - m.x - 3.4, y: m.top, w: 3.4, h: 0.24,
      fontFace: theme.fonts.condensed.face, fontSize: T.eyebrow.size,
      color: C.textLight, charSpacing: T.eyebrow.charSpacing,
      align: 'right', valign: 'middle', margin: 0
    });
  }
  if (deckTitle) {
    sl.addText(upper(deckTitle, T.footer.upper), {
      x: m.x, y: slideH - m.bottom - 0.22, w: slideW - 2 * m.x - 1.7, h: 0.22,
      fontFace: theme.fonts.condensed.face, fontSize: T.footer.size,
      color: C.textLight, charSpacing: T.footer.charSpacing, valign: 'middle', margin: 0
    });
  }
}

function drawCounter(sl, theme, o) {
  const T = theme.type;
  const m = theme.chrome.margins;
  const { slideNum, total, slideW, slideH } = o;
  const counter = `${String(slideNum).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  sl.addText(counter, {
    x: slideW - m.x - 1.7, y: slideH - m.bottom - 0.26, w: 1.7, h: 0.26,
    fontFace: theme.fonts.display.face, fontSize: T.footer.size + 1, bold: true,
    color: theme.colors.text, align: 'right', valign: 'middle', margin: 0
  });
}

function drawTablet(sl, pres, theme, o) {
  const outline = o.outline || (theme.chrome && theme.chrome.outline ? theme.colors.ink : null);
  sl.addShape(pres.ShapeType.roundRect, {
    x: o.x, y: o.y, w: o.w, h: o.h,
    fill: { color: o.fill || theme.colors.paper },
    line: outline
      ? { color: outline, width: theme.chrome.hairline }
      : { color: o.fill || theme.colors.paper, width: 0 },
    rectRadius: o.radius != null ? o.radius : theme.chrome.radius
  });
}

function drawNumeral(sl, theme, o) {
  sl.addText(String(o.text), {
    x: o.x, y: o.y, w: o.w, h: o.h,
    fontFace: theme.fonts.display.face,
    fontSize: o.size || theme.type.numeral.size,
    bold: true, color: o.color || theme.colors.ink,
    align: o.align || 'left', valign: o.valign || 'top',
    transparency: o.transparency || 0, margin: 0
  });
}

function drawCard(sl, pres, theme, o) {
  const a = accentAt(theme, o.index || 0);
  const fill = o.fillKey
    ? ((theme.colors.palette && theme.colors.palette[o.fillKey]) || theme.colors.paper)
    : a.fill;
  const ink = o.fillKey
    ? ((theme.colors.paletteInk && theme.colors.paletteInk[o.fillKey]) || contrastInk(theme, fill))
    : a.ink;

  drawTablet(sl, pres, theme, { x: o.x, y: o.y, w: o.w, h: o.h, fill, radius: o.radius });

  if (o.compact) {
    if (o.numeral) {
      drawNumeral(sl, theme, {
        x: o.x + 0.18, y: o.y + 0.12, w: 0.75, h: o.h - 0.24,
        text: o.numeral, size: 30, color: ink, valign: 'middle'
      });
    }
    if (o.headline) {
      const hs = theme.type.cardHeadline.size;
      sl.addText(upper(o.headline, theme.type.cardHeadline.upper), {
        x: o.x + 1.0, y: o.y + 0.10, w: o.w - 1.18, h: 0.34,
        fontFace: faceFor(theme, 'cardHeadline', hs), fontSize: hs, bold: true,
        color: ink, valign: 'top', margin: 0, lineSpacingMultiple: 1.05
      });
    }
    if (o.body) {
      sl.addText(o.body, o.headline
        ? {
          x: o.x + 1.0, y: o.y + 0.44, w: o.w - 1.18, h: o.h - 0.54,
          fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
          color: ink, valign: 'top', margin: 0, lineSpacingMultiple: 1.25
        }
        : {
          x: o.x + 1.0, y: o.y + 0.10, w: o.w - 1.18, h: o.h - 0.20,
          fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
          color: ink, valign: 'top', margin: 0, lineSpacingMultiple: 1.25
        });
    }
    return;
  }

  let y = o.y + 0.18;
  if (o.numeral) {
    drawNumeral(sl, theme, {
      x: o.x + 0.22, y, w: o.w - 0.44, h: 0.8,
      text: o.numeral, size: theme.type.numeral.size, color: ink
    });
    y += 0.82;
  }
  if (o.headline) {
    const hs = theme.type.cardHeadline.size;
    sl.addText(upper(o.headline, theme.type.cardHeadline.upper), {
      x: o.x + 0.22, y, w: o.w - 0.44, h: 0.52,
      fontFace: faceFor(theme, 'cardHeadline', hs), fontSize: hs, bold: true,
      color: ink, valign: 'top', margin: 0, lineSpacingMultiple: 1.05
    });
    y += 0.56;
  }
  if (o.body) {
    sl.addText(o.body, {
      x: o.x + 0.22, y, w: o.w - 0.44, h: Math.max(0.4, o.y + o.h - y - 0.18),
      fontFace: theme.fonts.body.face, fontSize: theme.type.cardBody.size,
      color: ink, valign: 'top', margin: 0, lineSpacingMultiple: 1.25
    });
  }
}

module.exports = { upper, contrastInk, paletteColor, paletteInk, accentAt, faceFor, drawChrome, drawCounter, drawTablet, drawNumeral, drawCard };
