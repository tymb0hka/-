import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.nebohod.game",
  appName: "Небоход",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
};

export default config;
