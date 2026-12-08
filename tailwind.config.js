/* ثيم الواجهة: أزرق هادئ ورمادي فاتح، زوايا صغيرة وظلال خفيفة (لوحة تحكم محاسبية) */
const brand = { 50: '#eef5fd', 100: '#d9e8fb', 200: '#b5d2f6', 300: '#86b5ef', 400: '#5597e6', 500: '#2f7de1', 600: '#1f6dd2', 700: '#1a59ac', 800: '#17498b', 900: '#143c71', 950: '#0d2648' };
const navy = { 50: '#f2f5f8', 100: '#e2e8ef', 200: '#c7d1dc', 300: '#9fb0c2', 400: '#71879e', 500: '#526b84', 600: '#3e556c', 700: '#334658', 800: '#2a3a4a', 900: '#1f2d3d', 950: '#141e29' };
module.exports = {
  content: ['index.html', 'screens/*.html', 'modals/*.html', 'js/*.js'],
  theme: {
    extend: {
      colors: { amber: brand, orange: navy },
      borderRadius: { xl: '6px', '2xl': '6px', '3xl': '8px' },
      fontWeight: { black: '700' },
      boxShadow: {
        sm: '0 1px 2px rgba(16,24,40,.06), 0 0 0 1px #e4e9f0',
        DEFAULT: '0 1px 3px rgba(16,24,40,.08), 0 0 0 1px #e4e9f0',
        lg: '0 4px 12px rgba(16,24,40,.08), 0 0 0 1px #e4e9f0',
        xl: '0 8px 24px rgba(16,24,40,.10)',
        '2xl': '0 16px 40px rgba(16,24,40,.18)'
      }
    }
  }
};
