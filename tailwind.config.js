/** =============================================================================================
 *  tailwind.config.js
 *  Lives in the project root, next to package.json.
 *
 *  Two jobs:
 *    1. `content` tells Tailwind which files to scan for class names. If a file is not
 *       listed here, its classes are thrown away and that screen comes out unstyled.
 *    2. `theme.extend` adds our SmartEdz colours, so we write bg-brand-500 instead of
 *       remembering a hex code. Change a value here and the whole app follows.
 * ============================================================================================= */

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}', './public/index.html'],

  theme: {
    extend: {
      colors: {
        /* SmartEdz blue — the main brand colour. 500 is the exact #3284c7. */
        brand: {
          50: '#eaf3fb',
          100: '#d3e6f6',
          200: '#a8cdec',
          300: '#7cb4e3',
          400: '#519bd9',
          500: '#3284c7',
          600: '#2a6ea8',
          700: '#215789',
          800: '#19416a',
          900: '#102a44',
        },
        /* SmartEdz orange — used sparingly, for highlights. 400 is the exact #f29132. */
        accent: {
          50: '#fdf1e4',
          100: '#fbe2c8',
          200: '#f7c591',
          300: '#f4a85b',
          400: '#f29132',
          500: '#d97b20',
          600: '#b4651a',
          700: '#8f5015',
        },
        /* The dark navy used for the sidebar later on. */
        ink: {
          700: '#1b3a5e',
          800: '#0f2744',
          900: '#0a1b30',
        },
      },

      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
      },

      boxShadow: {
        card: '0 1px 2px rgb(15 23 42 / 6%)',
        lift: '0 18px 44px rgb(15 23 42 / 14%)',
      },

      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.4s ease-out both',
      },
    },
  },

  plugins: [],
};