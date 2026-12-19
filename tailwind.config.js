/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#10201C',
          900: '#0A1512',
          800: '#122520',
          700: '#1A342D',
          600: '#24453B',
          500: '#33604F',
        },
        paper: {
          DEFAULT: '#F7F3E9',
          50: '#FCFAF4',
          100: '#F7F3E9',
          200: '#EFE8D8',
          300: '#E2D9C4',
          400: '#CFC3A6',
        },
        clay: {
          DEFAULT: '#D9603B',
          600: '#C14F2C',
          700: '#A03F21',
          200: '#F3B79F',
          100: '#FBE3D8',
        },
        sage: {
          DEFAULT: '#6E9C8B',
          600: '#557F70',
          700: '#3F6355',
          200: '#C6D9D0',
          100: '#E4EEE9',
        },
        chalk: '#F4F1E6',
      },
      fontFamily: {
        sans: ['Tajawal', 'system-ui', 'sans-serif'],
        display: ['"Reem Kufi"', 'Tajawal', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,32,28,.06), 0 12px 32px -18px rgba(16,32,28,.35)',
        lift: '0 18px 50px -24px rgba(16,32,28,.55)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
      keyframes: {
        floaty: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        pulseRing: {
          '0%': { boxShadow: '0 0 0 0 rgba(217,96,59,.55)' },
          '70%': { boxShadow: '0 0 0 10px rgba(217,96,59,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(217,96,59,0)' },
        },
        fadeUp: {
          from: { opacity: 0, transform: 'translateY(10px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
      },
      animation: {
        floaty: 'floaty 6s ease-in-out infinite',
        pulseRing: 'pulseRing 1.8s ease-out infinite',
        fadeUp: 'fadeUp .45s ease-out both',
      },
    },
  },
  plugins: [],
};
