/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        vinewood: {
          // Exact VINEWOOD Reference 1 Maroon Palette
          shell: '#3B1218',
          sidebar: '#290A10',
          darkest: '#24070C',
          deep: '#351117',
          base: '#42141B',
          card: '#4A1620',
          cardElevated: '#551B25',
          cardBorder: '#64212D',
          primary: '#621F29',
          secondary: '#722A34',
          accent: '#84353F',
          hero: '#9C414B',
          heroGradientEnd: '#7A2834',
          
          // Outer blush & light accents
          outerBg: '#F3DCDC',
          blush: '#F3DCDC',
          blushLight: '#F4EAEA',
          cream: '#FFF5F5',
          mauve: '#C9AEB2',
          mutedText: '#B89B9F',
          
          // Backwards compatibility aliases
          red: '#621F29',
          redHover: '#722A34',
          redLight: '#F5EBEB',
          canvas: '#3B1218',
          surface: '#4A1620',
          darkText: '#FFF5F5',
          border: '#64212D',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace']
      },
      boxShadow: {
        shell: '0 25px 70px -15px rgba(36, 7, 12, 0.65), 0 10px 30px -5px rgba(36, 7, 12, 0.4)',
        card: '0 4px 20px -4px rgba(25, 4, 8, 0.45)',
        hero: '0 12px 35px -5px rgba(98, 31, 41, 0.5)',
        glow: '0 0 20px rgba(156, 65, 75, 0.4)',
        maroon: '0 4px 20px -2px rgba(98, 31, 41, 0.45)',
      },
      borderRadius: {
        xl: '14px',
        '2xl': '18px',
        '3xl': '24px',
        '4xl': '32px',
        '5xl': '40px'
      }
    },
  },
  plugins: [],
}
