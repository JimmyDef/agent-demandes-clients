import { expect, it } from "vitest";

import nextConfig from "@/next.config";

it("protège toutes les pages : ni cadre, ni script, ni envoi de données vers un autre site", async () => {
  const [{ source, headers }] = await nextConfig.headers!();
  const sent = Object.fromEntries(headers.map(({ key, value }) => [key, value]));
  expect(source).toBe("/:path*");
  expect(sent["Content-Security-Policy"]).toContain("default-src 'self'");
  expect(sent["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  expect(sent["Content-Security-Policy"]).not.toMatch(/https?:|\*|unsafe-eval/);
  expect(sent["X-Content-Type-Options"]).toBe("nosniff");
});
