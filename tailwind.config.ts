import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#fef1f1",
          100: "#fee0e0",
          200: "#ffc7c7",
          300: "#ff9e9e",
          400: "#ff5252",
          500: "#E02B2B",
          600: "#c41e1e",
          700: "#a51a1a",
          800: "#881919",
          900: "#6e1616",
          950: "#3c0808",
        },
      },
      animation: {
        'spin-slow': 'spin 3s linear infinite',
      },
    },
  },
  plugins: [],
};

export default config;
