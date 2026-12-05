export const FONT_FAMILIES = {
  heading: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  body: "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
} as const;

export const TYPOGRAPHY_SCALE = {
  h1: { fontFamily: FONT_FAMILIES.heading, fontSize: '28px', lineHeight: '36px', fontWeight: 600 },
  h2: { fontFamily: FONT_FAMILIES.heading, fontSize: '18px', lineHeight: '26px', fontWeight: 600 },
  h3: { fontFamily: FONT_FAMILIES.heading, fontSize: '16px', lineHeight: '24px', fontWeight: 600 },
  body: { fontFamily: FONT_FAMILIES.body, fontSize: '14px', lineHeight: '22px', fontWeight: 400 },
  table: { fontFamily: FONT_FAMILIES.body, fontSize: '13px', lineHeight: '20px', fontWeight: 400 },
  caption: { fontFamily: FONT_FAMILIES.body, fontSize: '12px', lineHeight: '18px', fontWeight: 400 },
  technical: {
    fontFamily: FONT_FAMILIES.mono,
    fontSize: '12px',
    lineHeight: '18px',
    fontWeight: 400,
    fontFeatureSettings: '"tnum" 1, "lnum" 1',
  },
  kpi: {
    fontFamily: FONT_FAMILIES.heading,
    fontSize: '32px',
    lineHeight: '38px',
    fontWeight: 600,
    fontFeatureSettings: '"tnum" 1, "lnum" 1',
  },
} as const;

export type TypographyTokenName = keyof typeof TYPOGRAPHY_SCALE;
