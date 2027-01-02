// Colour-blind safe palette + shape cues (v1.4).
//
// The game never relies on colour alone: every colour-coded cue also has a
// shape or text cue (target glyph, countdown ring dashes, FLICK/STEAL state
// labels, hatch pattern on the STEAL window). On top of that, the "cb"
// palette swaps the blue/gold/red triad for the Okabe–Ito colour-blind safe
// set so deuteranopia / protanopia / tritanopia players keep full contrast.
//
// Pure data + one lookup — safe to import in tests/unit.html.

export const PALETTES = {
  default: {
    key: 'default',
    label: 'STANDARD',
    cues: false,
    // primary "ok / go" colour family
    ok: '#35c8ff',
    okBright: '#7fe0ff',
    okRgb: '53,200,255',
    okBrightRgb: '180,240,255',
    discLight: '#8fe4ff',
    discMid: '#1f8fff',
    okDeep: '#0a58cf',
    okSoft: 'rgba(53,200,255,0.95)',
    okGlow: 'rgba(53,200,255,0.85)',
    okHalo0: 'rgba(80,210,255,0.30)',
    okHalo1: 'rgba(80,210,255,0)',
    bar0: '#0b84ff',
    bar1: '#7fe0ff',
    // gold / perfect / in-window family
    gold: '#ffd24a',
    goldRgb: '255,210,74',
    goldText: '#ffe08a',
    goldLight: '#fff8d8',
    goldMid: '#ffc94a',
    goldDeep: '#9a5b00',
    goldSoft: 'rgba(255,210,74,0.75)',
    goldDim: 'rgba(255,210,74,0.42)',
    goldGlow: 'rgba(255,210,74,0.9)',
    // danger / miss / late family
    danger: '#ff5470',
    dangerRgb: '255,84,112',
    dangerSoft: 'rgba(255,92,110,0.95)',
    dangerHp: '#ff6b7f',
    miss: '#8fa3c0',
    expireRing: 'rgba(150,170,200,0.6)',
    // ghost / rival family
    ghost: '#c6a6ff',
    ghostRgb: '198,166,255',
    ghostSoft: 'rgba(198,166,255,0.75)',
  },
  cb: {
    key: 'cb',
    label: 'COLOUR-BLIND SAFE',
    cues: true,
    // Okabe–Ito: sky blue for go, orange for gold/perfect, vermillion for danger
    ok: '#56B4E9',
    okBright: '#A6DDF7',
    okRgb: '86,180,233',
    okBrightRgb: '214,240,252',
    discLight: '#BFE9FA',
    discMid: '#2B9FD8',
    okDeep: '#0A4E77',
    okSoft: 'rgba(86,180,233,0.95)',
    okGlow: 'rgba(86,180,233,0.85)',
    okHalo0: 'rgba(86,180,233,0.30)',
    okHalo1: 'rgba(86,180,233,0)',
    bar0: '#0072B2',
    bar1: '#56B4E9',
    gold: '#E69F00',
    goldRgb: '230,159,0',
    goldText: '#FFD27A',
    goldLight: '#FFF1D6',
    goldMid: '#F2A900',
    goldDeep: '#7A4E00',
    goldSoft: 'rgba(230,159,0,0.80)',
    goldDim: 'rgba(230,159,0,0.45)',
    goldGlow: 'rgba(230,159,0,0.9)',
    danger: '#D55E00',
    dangerRgb: '213,94,0',
    dangerSoft: 'rgba(213,94,0,0.95)',
    dangerHp: '#D55E00',
    miss: '#BDBDBD',
    expireRing: 'rgba(190,190,190,0.6)',
    ghost: '#CC79A7',
    ghostRgb: '204,121,167',
    ghostSoft: 'rgba(204,121,167,0.80)',
  },
};

/** Resolve a palette by key — unknown keys fall back to the standard palette. */
export function paletteFor(key) {
  return PALETTES[key] || PALETTES.default;
}

/** Short operator-facing line for the settings panel / docs. */
export function paletteLine(key) {
  const p = paletteFor(key);
  return `${p.label}${p.cues ? ' · SHAPE CUES ON' : ''}`;
}
