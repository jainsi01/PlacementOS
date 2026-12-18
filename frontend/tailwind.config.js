/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FFF8FB',
        canvasSecondary: '#F5F8FF',
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#25243A',
          secondary: '#4B4B63',
          muted: '#77788C',
          subtle: '#9E9FB2',
        },
        line: {
          DEFAULT: '#F0DCE6',
          soft: '#E2EAF5',
        },
        primary: {
          50: '#FFF1F5',
          100: '#FCE4EC',
          200: '#F9C6D7',
          300: '#F49AB8',
          400: '#ED739B',
          500: '#E75480',
          600: '#E75480',
          700: '#C93668',
          800: '#A52753',
        },
        secondary: {
          50: '#F3F8FF',
          100: '#E3F0FF',
          200: '#C4DFFE',
          300: '#98C7FB',
          400: '#6AAAF2',
          500: '#4A90E2',
          600: '#4A90E2',
          700: '#285B9A',
          800: '#1D4373',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(37, 36, 58, 0.04), 0 1px 2px -1px rgba(231, 84, 128, 0.06)',
        elevated: '0 12px 28px -6px rgba(37, 36, 58, 0.08), 0 4px 10px -3px rgba(231, 84, 128, 0.09)',
        pinkGlow: '0 8px 20px -4px rgba(231, 84, 128, 0.28)',
      },
      borderRadius: {
        card: '0.875rem',
        control: '0.625rem',
      },
    },
  },
  plugins: [],
};
