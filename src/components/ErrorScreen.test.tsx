// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import AppError from "@/app/(app)/error";

afterEach(cleanup);

describe("app error screen", () => {
  it("explains in Vietnamese and retries", () => {
    const reset = vi.fn();
    render(<AppError error={new Error("boom")} reset={reset} />);
    expect(screen.getByRole("heading", { name: "Chưa mở được trang này" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refresh).toHaveBeenCalled();
    expect(reset).toHaveBeenCalled();
  });
});
