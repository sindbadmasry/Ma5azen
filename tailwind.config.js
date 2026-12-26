/* ثيم الواجهة: ألوان Odoo (بنفسجي #714B67 ورمادي هادي)، زوايا صغيرة وخطوط خفيفة.
   amber = اللون الأساسي، و orange و slate = درجات الرمادي */
const brand = { 50: '#f8f5f7', 100: '#f0e9ee', 200: '#dfd0da', 300: '#c5aebe', 400: '#a07f96', 500: '#875a7b', 600: '#714b67', 700: '#5d3e55', 800: '#4a3144', 900: '#392635', 950: '#241822' };
const grey = { 50: '#f9fafb', 100: '#f1f2f4', 200: '#e7e9ed', 300: '#d8dadd', 400: '#8a8e98', 500: '#6b7280', 600: '#4b5563', 700: '#374151', 800: '#1f2937', 900: '#111827', 950: '#0b0f17' };
module.exports = {
  content: ['index.html', 'screens/*.html', 'modals/*.html', 'js/*.js'],
  theme: {
    extend: {
      colors: { amber: brand, orange: grey, slate: grey },
      borderRadius: { xl: '4px', '2xl': '4px', '3xl': '4px' },
      fontWeight: { bold: '500', extrabold: '600', black: '600' },
      boxShadow: {
        sm: '0 0 0 1px #d8dadd',
        DEFAULT: '0 0 0 1px #d8dadd',
        lg: '0 2px 8px rgba(17,24,39,.08), 0 0 0 1px #d8dadd',
        xl: '0 8px 24px rgba(17,24,39,.12)',
        '2xl': '0 12px 32px rgba(17,24,39,.2)'
      }
    }
  }
};
