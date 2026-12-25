/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: '#E8C99B',
        'parchment-light': '#F5DEB3',
        burgundy: '#650F16',
        maroon: '#380B0B',
        gold: '#C69B47',
        'dark-brown': '#321A12',
        forest: '#163D30',
        midnight: '#152E48',
        cream: '#FFF1D0',
      },
      fontFamily: {
        blackletter: ['"UnifrakturMaguntia"', 'serif'],
        display: ['"Cinzel Decorative"', 'serif'],
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        body: ['"Crimson Text"', '"Lora"', 'Georgia', 'serif'],
        ui: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        parchment: '0 10px 30px rgba(50, 26, 18, 0.35), inset 0 0 60px rgba(139, 90, 43, 0.18)',
        seal: '0 6px 18px rgba(56, 11, 11, 0.55), inset 0 2px 4px rgba(255, 241, 208, 0.25)',
        gold: '0 0 22px rgba(198, 155, 71, 0.45)',
      },
    },
  },
  plugins: [],
};
