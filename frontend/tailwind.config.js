/** @type {import('tailwindcss').Config} */
const v = (name) => `var(--${name})`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        'surface-2': v('surface-2'),
        separator: v('separator'),
        label: v('label'),
        'label-2': v('label-2'),
        'label-3': v('label-3'),
        blue: v('blue'),
        red: v('red'),
        pink: v('pink'),
        green: v('green'),
        orange: v('orange'),
        indigo: v('indigo'),
        fill: v('fill'),
        'blue-tint': v('blue-tint'),
        'red-tint': v('red-tint'),
        'pink-tint': v('pink-tint'),
        'green-tint': v('green-tint'),
        'orange-tint': v('orange-tint'),
        'indigo-tint': v('indigo-tint'),
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', '"Inter Variable"', 'Inter', '"Segoe UI"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'large-title': ['34px', { lineHeight: '41px', letterSpacing: '0.011em', fontWeight: '700' }],
        title: ['22px', { lineHeight: '28px', letterSpacing: '-0.012em', fontWeight: '600' }],
        headline: ['17px', { lineHeight: '22px', letterSpacing: '-0.022em', fontWeight: '600' }],
        body: ['var(--body-size)', { lineHeight: 'var(--body-leading)', letterSpacing: '-0.016em' }],
        callout: ['var(--callout-size)', { lineHeight: 'var(--callout-leading)', letterSpacing: '-0.01em' }],
        footnote: ['13px', { lineHeight: '18px', letterSpacing: '-0.006em' }],
        caption: ['12px', { lineHeight: '16px' }],
      },
      borderRadius: { control: '12px', card: '16px', sheet: '22px' },
      boxShadow: {
        card: 'var(--shadow-card)',
        float: 'var(--shadow-float)',
        focus: '0 0 0 4px color-mix(in srgb, var(--blue) 35%, transparent)',
      },
      maxWidth: { content: '1100px' },
      transitionTimingFunction: { apple: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
    },
  },
  plugins: [],
};
