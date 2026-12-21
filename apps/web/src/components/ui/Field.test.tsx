import { Field, FieldError, Input } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

describe("Field / FieldError", () => {
  it("wires label, description and error ids into the control", () => {
    render(
      <Field label="配对码" description="输入本机显示的配对码" error="配对码不正确，剩余 4 次尝试">
        <Input aria-label="配对码" />
      </Field>,
    );
    const input = screen.getByLabelText("配对码");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ")).toHaveLength(2);
    expect(screen.getByText("输入本机显示的配对码")).toHaveAttribute(
      "id",
      describedBy.split(" ")[0],
    );
    expect(screen.getByRole("alert")).toHaveTextContent("配对码不正确，剩余 4 次尝试");
    expect(screen.getByRole("alert")).toHaveAttribute("id", describedBy.split(" ")[1]);
  });

  it("supports render-prop controls, clears errors and keeps focus stable", async () => {
    const { rerender } = render(
      <Field label="名称" error={null} id="name-field">
        {({ id, ...aria }) => <input id={id} {...aria} aria-label="名称" />}
      </Field>,
    );
    const input = screen.getByLabelText("名称");
    input.focus();
    expect(input).toHaveFocus();
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");

    rerender(
      <Field label="名称" error="名称不能为空" id="name-field">
        {({ id, ...aria }) => <input id={id} {...aria} aria-label="名称" />}
      </Field>,
    );
    expect(screen.getByLabelText("名称")).toHaveFocus();
    expect(screen.getByLabelText("名称")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("名称不能为空");
    expect(screen.getByRole("alert").className).toContain("text-ds-danger");

    rerender(
      <Field label="名称" error={null} id="name-field">
        {({ id, ...aria }) => <input id={id} {...aria} aria-label="名称" />}
      </Field>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("名称")).not.toHaveAttribute("aria-invalid");
  });

  it("labels the required state and wraps long errors", () => {
    render(
      <Field label="项目名称" required error={"错误".repeat(80)}>
        <Input aria-label="项目名称" />
      </Field>,
    );
    expect(screen.getByLabelText("项目名称")).toHaveAttribute("aria-required", "true");
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("alert").className).toContain("overflow-wrap:anywhere");
  });

  it("allows standalone FieldError rendering", () => {
    const { rerender } = render(<FieldError message={null} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(<FieldError message="保存失败" id="err-1" />);
    expect(screen.getByRole("alert")).toHaveAttribute("id", "err-1");
    expect(screen.getByRole("alert")).toHaveTextContent("保存失败");
  });

  it("keeps label click focusing native controls", async () => {
    render(
      <Field label="名称">
        <Input aria-label="名称" />
      </Field>,
    );
    await userEvent.setup().click(screen.getByText("名称"));
    expect(screen.getByLabelText("名称")).toHaveFocus();
  });
});
