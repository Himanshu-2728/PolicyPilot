export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts}"],
  theme: {
    extend: {
      boxShadow: {
        panel: "0 24px 70px rgba(15, 23, 42, 0.12)",
        spatial: "0 22px 70px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.65)",
        depth: "0 16px 36px rgba(15, 23, 42, 0.18)",
      },
    },
  },
  plugins: [],
  // HMR trigger
};
