import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#09090B', ink2: '#111114', card: '#17171C', line: '#26262E',
        paper: '#F4F1EC', mute: '#96949C',
        ember: '#FF6542', violet: '#9678FF', mint: '#73D6A3',
      },
      fontFamily: { display: ['var(--font-display)', 'system-ui', 'sans-serif'], sans: ['var(--font-body)', 'system-ui', 'sans-serif'], mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'] },
      letterSpacing: { tightest: '-0.045em' },
      keyframes: {
        drift: { '0%,100%': { transform: 'translate3d(0,0,0) scale(1)' }, '50%': { transform: 'translate3d(3%,-4%,0) scale(1.12)' } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        pulseDot: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
      },
      animation: { drift: 'drift 22s ease-in-out infinite', marquee: 'marquee 40s linear infinite', pulseDot: 'pulseDot 2.2s ease-in-out infinite' },
    },
  },
  plugins: [],
};
export default config;
