/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'warm-beige': '#F0EADA',
        'cream-white': '#FCF4EE',
        'soft-ivory': '#FFFAF5',
        'espresso': '#302424',
        'espresso-hover': '#433333',
        'muted-taupe': '#AC9F92',
        'champagne': '#B79E7E',
        'soft-champagne': '#E7DCCB',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Tamil', 'system-ui', 'sans-serif'],
        heading: ['DM Sans', 'Noto Sans Tamil', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
