/* ============================================================
   COMBODRIVE — THEME & TAILWIND ENGINE
   Sincronização de temas com o ComboBoy e tokens do Tailwind CSS
   ============================================================ */

// Leitura e aplicação do tema escolhido no ComboBoy (localStorage)
const TEMAS_DRIVE = [
  { id: 'comboboy', brand: '#F3721B', brandRgb: '243, 114, 27', brandHover: '#ff8c3a', bgDark: '#0d1117', surface: '#131315', surface2: '#161b22', surface3: '#202025' },
  { id: 'jogos-digitais', brand: '#06B9D0', brandRgb: '6, 185, 208', brandHover: '#25d5eb', bgDark: '#07131d', surface: '#0a1926', surface2: '#0b1c2b', surface3: '#122c42' },
  { id: 'unicap', brand: '#C2842E', brandRgb: '194, 132, 46', brandHover: '#da9739', bgDark: '#14110d', surface: '#1c1712', surface2: '#201b14', surface3: '#2d251c' },
  { id: 'eva-01', brand: '#27C93F', brandRgb: '39, 201, 63', brandHover: '#35e64f', bgDark: '#0c0714', surface: '#140c21', surface2: '#150c24', surface3: '#23143d' },
  { id: 'allblack', brand: '#8b949e', brandRgb: '139, 148, 158', brandHover: '#c9d1d9', bgDark: '#000000', surface: '#0a0a0a', surface2: '#090909', surface3: '#1a1a1a' }
];

function sincronizarTemaDoComboBoy() {
  try {
    const idx = parseInt(localStorage.getItem('unity_pref_tema_index') || '0', 10);
    const t = TEMAS_DRIVE[idx] || TEMAS_DRIVE[0];
    const root = document.documentElement;
    root.style.setProperty('--brand-color', t.brand);
    root.style.setProperty('--brand-rgb', t.brandRgb);
    root.style.setProperty('--brand-hover', t.brandHover);
    root.style.setProperty('--bg-dark', t.bgDark);
    root.style.setProperty('--bg-surface', t.surface);
    root.style.setProperty('--bg-surface2', t.surface2);
    root.style.setProperty('--bg-surface3', t.surface3);
  } catch(e){}
}

sincronizarTemaDoComboBoy();

window.addEventListener('storage', (e) => {
  if (e.key === 'unity_pref_tema_index') {
    sincronizarTemaDoComboBoy();
  }
});

if (typeof tailwind !== 'undefined') {
  tailwind.config = {
    darkMode: "class",
    theme: {
      extend: {
        colors: {
          background:      "var(--bg-dark, #0D0D0F)",
          surface:         "var(--bg-surface, #131315)",
          "surface-2":     "var(--bg-surface2, #19191D)",
          "surface-3":     "var(--bg-surface3, #202025)",
          "surface-4":     "#2A2A30",
          "text-primary":  "#FFFFFF",
          "text-secondary":"#B8B8C0",
          "text-muted":    "#777780",
          border:          "#2A2A30",
          "border-hover":  "#3A3A42",
          brand:           "var(--brand-color, #FF7A00)",
          "brand-hover":   "var(--brand-hover, #FF8C1A)",
          "brand-active":  "var(--brand-color, #E86D00)",
          "brand-soft":    "rgba(var(--brand-rgb, 255,122,0), 0.12)",
          success:         "#22C55E",
          warning:         "#FACC15",
          error:           "#EF4444",
          info:            "#3B82F6",
        },
        borderRadius: { DEFAULT: "0.25rem", lg: "0.5rem", xl: "0.75rem", full: "9999px" },
        fontFamily: { sans: ["Inter","sans-serif"] },
        boxShadow: { glow: "0 0 40px rgba(var(--brand-rgb, 255,122,0), 0.12)" }
      }
    }
  };
}
