// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import MoneyInput from "./MoneyInput";

afterEach(cleanup);

function Harness({ start = "" }: { start?: string }) {
  const [v, setV] = useState(start);
  return <MoneyInput aria-label="amount" value={v} onValueChange={setV} />;
}

const type = (el: HTMLInputElement, value: string, caret = value.length) => {
  el.focus();
  el.setSelectionRange(caret, caret);
  fireEvent.change(el, { target: { value, selectionStart: caret, selectionEnd: caret } });
};

describe("MoneyInput", () => {
  it("adds thousands dots as digits come in", () => {
    const { getByLabelText } = render(<Harness />);
    const el = getByLabelText("amount") as HTMLInputElement;
    type(el, "1000");
    expect(el.value).toBe("1.000");
    type(el, "1.0000");
    expect(el.value).toBe("10.000");
    expect(el.inputMode).toBe("numeric");
  });

  it("keeps shorthand as typed", () => {
    const { getByLabelText } = render(<Harness start="35" />);
    const el = getByLabelText("amount") as HTMLInputElement;
    type(el, "35k");
    expect(el.value).toBe("35k");
  });
});
