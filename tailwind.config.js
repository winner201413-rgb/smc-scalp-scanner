/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        term: {
          bg: '#05070a',
          panel: '#0a0e14',
          panel2: '#0d1219',
          edge: '#1a212c',
          edge2: '#283341',
          text: '#d6e2ef',
          dim: '#7a8a9d',
          muted: '#4a5868',
        },
        bull: {
          DEFAULT: '#16e088',
          dim: '#0c8f54',
          bg: 'rgba(22,224,136,0.10)',
        },
        bear: {
          DEFAULT: '#ff5277',
          dim: '#a8334f',
          bg: 'rgba(255,82,119,0.10)',
        },
        accent: {
          DEFAULT: '#ffb020',
          dim: '#a87420',
        },
        info: {
          DEFAULT: '#3ea6ff',
          dim: '#1f6bb0',
        },
      },
      animation: {
        'pulse-fast': 'pulse 1.2s cubic-bezier(0.4,0,0.6,1) infinite',
        'fade-in': 'fadeIn 0.25s ease-out',
        'scan': 'scan 1.4s ease-in-out infinite',
        'glow-bull': 'glowBull 2s ease-in-out infinite',
        'glow-bear': 'glowBear 2s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        scan: {
          '0%,100%': { opacity: '0.35' },
          '50%': { opacity: '1' },
        },
        glowBull: {
          '0%,100%': { boxShadow: '0 0 22px rgba(22,224,136,0.18)' },
          '50%': { boxShadow: '0 0 42px rgba(22,224,136,0.45)' },
        },
        glowBear: {
          '0%,100%': { boxShadow: '0 0 22px rgba(255,82,119,0.18)' },
          '50%': { boxShadow: '0 0 42px rgba(255,82,119,0.45)' },
        },
      },
    },
  },
  plugins: [],
};
