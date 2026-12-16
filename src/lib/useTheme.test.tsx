// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, useTheme } from "./theme";

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
});

describe("useTheme", () => {
  it("reads the theme on screen and follows later changes", async () => {
    applyTheme(document, "light");
    const { result } = renderHook(() => useTheme());
    expect(result.current).toBe("light");
    await act(async () => {
      applyTheme(document, "dark");
      await Promise.resolve();
    });
    expect(result.current).toBe("dark");
  });
});
