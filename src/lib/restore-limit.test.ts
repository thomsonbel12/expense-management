import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { MAX_RESTORE_BYTES, RESTORE_TOO_BIG } from "./restore-limit";

describe("restore limit", () => {
  it("stays under Vercel's 4.5 MB request body cap", () => {
    expect(MAX_RESTORE_BYTES).toBe(4 * 1024 * 1024);
    expect(RESTORE_TOO_BIG).toBe("File lớn quá 4 MB, không khôi phục được");
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe("4.5mb");
  });
});
