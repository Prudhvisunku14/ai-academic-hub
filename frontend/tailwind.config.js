export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        notion: {
          canvas: '#ffffff',
          sidebar: '#f6f5f4',
          hover: '#efeeec',
          blue: '#0075de',
          text: '#31302e',
          muted: '#615d59',
          meta: '#8a8780',
          border: 'rgba(0,0,0,0.1)',
        },
      },
      boxShadow: {
        card: '0 14px 28px -18px rgba(15, 15, 15, 0.16), 0 10px 10px -14px rgba(15, 15, 15, 0.1)',
      },
    },
  },
  plugins: [],
};
