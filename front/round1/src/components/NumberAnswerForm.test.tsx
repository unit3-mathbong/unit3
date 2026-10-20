import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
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

  it.each(["999999999999999999999", "1000", "-1000", "1e309"])("rejects out-of-range answer %s without submitting", (value) => {
    const onSubmit = vi.fn();
    render(<NumberAnswerForm onSubmit={onSubmit} />);
    const input = screen.getByLabelText("답 입력");
    fireEvent.change(input, { target: { value } });
    fireEvent.submit(input.closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("allows correction after an oversized answer", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<NumberAnswerForm onSubmit={onSubmit} />);
    const input = screen.getByLabelText("답 입력");
    await user.type(input, "99999");
    await user.click(screen.getByRole("button", { name: "확인" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, "12.5");
    await user.click(screen.getByRole("button", { name: "확인" }));
    expect(onSubmit).toHaveBeenCalledWith(12.5);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
