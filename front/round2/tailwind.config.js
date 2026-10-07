/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { club: { ink: '#273d39', green: '#236d4d', cream: '#fffdf4', orange: '#ee8050' } },
    },
  },
  plugins: [],
};
