import vinext from "vinext";
import { defineConfig } from "vite";
export default defineConfig(({ command }) => {
  return {
    base: command === "build" ? "/SWITCH/" : "/",
    plugins: [vinext()],
  };
});
