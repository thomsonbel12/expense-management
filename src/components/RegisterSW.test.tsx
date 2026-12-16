// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import RegisterSW from "./RegisterSW";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("RegisterSW", () => {
  it("registers the worker under this deploy's build id", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "abc123");
    const register = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "serviceWorker", { value: { register }, configurable: true });
    render(<RegisterSW />);
    expect(register).toHaveBeenCalledWith("/sw.js?v=abc123");
  });
});
