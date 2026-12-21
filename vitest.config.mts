import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/**/*.test.ts"], exclude: ["tests/**/*.int.test.ts"], environment: "node" },
      },
      {
        // Hits the real database in DATABASE_URL. Creates and deletes its own eval users.
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/**/*.int.test.ts"],
          environment: "node",
          setupFiles: ["dotenv/config"],
          testTimeout: 30_000,
          hookTimeout: 60_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
