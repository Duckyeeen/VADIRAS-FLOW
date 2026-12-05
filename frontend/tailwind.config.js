/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        heading: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Geist"',
          '"Be Vietnam Pro"',
          'system-ui',
          'sans-serif',
        ],
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // Workspace Refined Minimalism + Semantic Palette
        vdr: {
          bg: '#F5F6F2',
          surface: '#FFFFFF',
          secondarySurface: '#F0F2EA',
          subtle: '#F0F2EA',
          sidebar: '#202619',
          sidebarHover: '#2B3322',
          sidebarActive: '#2E3724',
          primary: '#65734B',
          primaryHover: '#535F3D',
          sage: '#A6AD87',
          accent: '#D5DF85',
          text: '#20251D',
          secondary: '#818779',
          border: '#E7E9E1',
          blue: '#647FCE',
          teal: '#3C9A7B',
          amber: '#D6A044',
          coral: '#D56A62',
          violet: '#8B78C5',
        },
        // Landing & Auth Dark Olive Luminous Palette
        'olive-black': '#10140C',
        'dark-forest': '#171D13',
        'olive-green': '#303923',
        'muted-sage': '#747C5E',
        'soft-sage': '#A6AD87',
        'luminous-lime': '#D5DF85',
        'warm-white': '#E7E8D9',
        'pure-white': '#FFFFFF',
        surface: '#10140C',
        'surface-low': '#141910',
        'surface-panel': '#171D13',
        'surface-elevated': '#1E2518',
        'surface-olive': '#303923',
      },
      borderRadius: {
        btn: '7px',
      },
      transitionDuration: {
        fast: '120ms',
        normal: '180ms',
        medium: '220ms',
        slow: '300ms',
        chart: '500ms',
      },
      transitionTimingFunction: {
        vdr: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      boxShadow: {
        card: '0 1px 2px rgba(32, 37, 29, 0.04)',
        popover: '0 12px 28px -4px rgba(32, 38, 25, 0.14)',
        elevated: '0 24px 48px -12px rgba(32, 38, 25, 0.20)',
        glass: '0 24px 64px -20px rgba(0, 0, 0, 0.72), inset 0 1px 0 0 rgba(231, 232, 217, 0.08)',
        'lime-soft': '0 0 36px -6px rgba(213, 223, 133, 0.24)',
        'white-cta': '0 10px 30px -10px rgba(255, 255, 255, 0.22)',
      },
      backgroundImage: {
        'dot-grid': 'radial-gradient(rgba(166, 173, 135, 0.16) 1px, transparent 1px)',
      },
      backgroundSize: {
        'dot-grid': '22px 22px',
      },
    },
  },
  plugins: [],
};
