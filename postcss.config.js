/** =============================================================================================
 *  postcss.config.js
 *  Lives in the project root, next to package.json.
 *
 *  This is the file that actually switches Tailwind on. Create React App reads it and runs
 *  Tailwind over your CSS. Without this file you get no styling at all, and no error either.
 * ============================================================================================= */

module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};