import { describe, expect, it } from "vitest";

import { safeHttpUrl } from "./app-links";

describe("safeHttpUrl", () => {
  it("keeps web addresses and refuses every other scheme", () => {
    expect(safeHttpUrl("https://accounts.google.com/o/oauth2?x=1")).toBe("https://accounts.google.com/o/oauth2?x=1");
    expect(safeHttpUrl("http://127.0.0.1:8085/callback")).toBe("http://127.0.0.1:8085/callback");
    for (const link of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,x", "smb://host/share", "not a link", ""]) {
      expect(safeHttpUrl(link), link).toBeNull();
    }
  });
});
