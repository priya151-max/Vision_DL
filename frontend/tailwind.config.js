export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#0F3D2E",
        accent: "#F59E0B",
        success: "#22C55E",
        warning: "#FACC15",
        danger: "#EF4444",
        shell: "#F7FAF9",
        forest: "#24483B",
        sage: "#DDEBE3",
        cream: "#F8F6EF",
        honey: "#E9B44C",
        mint: "#E7F0EA",
        clay: "#9B6B43"
      },
      borderRadius: { soft: "18px", panel: "20px" },
      boxShadow: {
        soft: "0 18px 50px rgba(15, 61, 46, 0.10)",
        lift: "0 24px 70px rgba(15, 61, 46, 0.16)"
      }
    }
  },
  plugins: []
};
