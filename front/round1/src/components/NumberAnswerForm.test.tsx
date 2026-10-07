import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NumberAnswerForm } from "./NumberAnswerForm";

describe("NumberAnswerForm", () => {
  it("calls onSubmit with the parsed number and clears the input", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();
    render(<NumberAnswerForm onSubmit={handleSubmit} />);

    const input = screen.getByLabelText("답 입력");
    await user.type(input, "21.8");
    await user.click(screen.getByRole("button", { name: "확인" }));

    expect(handleSubmit).toHaveBeenCalledWith(21.8);
    expect(input).toHaveValue(null);
  });

  it("does not call onSubmit when the input is empty", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();
    render(<NumberAnswerForm onSubmit={handleSubmit} />);

    await user.click(screen.getByRole("button", { name: "확인" }));

    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it("disables the input and button when disabled", () => {
    render(<NumberAnswerForm onSubmit={vi.fn()} disabled />);

    expect(screen.getByLabelText("답 입력")).toBeDisabled();
    expect(screen.getByRole("button", { name: "확인" })).toBeDisabled();
  });
});
