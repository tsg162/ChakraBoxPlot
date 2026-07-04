import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.js",
      name: "ChakraBoxPlot",
      fileName: (format) =>
        format === "iife" ? "chakra-box-plot.iife.js" : "chakra-box-plot.js",
      formats: ["es", "iife"]
    },
    rollupOptions: {
      output: {
        exports: "named"
      }
    },
    sourcemap: true
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/unit/**/*.test.js"]
  }
});
