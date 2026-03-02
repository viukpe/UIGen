import { test, expect, afterEach, describe } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ToolInvocationDisplay, getToolLabel } from "../ToolInvocationDisplay";
import type { ToolInvocation } from "ai";

afterEach(() => {
  cleanup();
});

function makeToolInvocation(
  toolName: string,
  args: Record<string, unknown>,
  state: "call" | "result" = "call"
): ToolInvocation {
  if (state === "result") {
    return { state, toolCallId: "test-id", toolName, args, result: {} };
  }
  return { state, toolCallId: "test-id", toolName, args };
}

describe("getToolLabel", () => {
  describe("str_replace_editor", () => {
    test("create command shows 'Creating {filename}'", () => {
      expect(getToolLabel("str_replace_editor", { command: "create", path: "/components/Card.jsx" }))
        .toBe("Creating Card.jsx");
    });

    test("str_replace command shows 'Editing {filename}'", () => {
      expect(getToolLabel("str_replace_editor", { command: "str_replace", path: "/components/Card.jsx" }))
        .toBe("Editing Card.jsx");
    });

    test("insert command shows 'Editing {filename}'", () => {
      expect(getToolLabel("str_replace_editor", { command: "insert", path: "/App.jsx" }))
        .toBe("Editing App.jsx");
    });

    test("view command shows 'Reading {filename}'", () => {
      expect(getToolLabel("str_replace_editor", { command: "view", path: "/App.jsx" }))
        .toBe("Reading App.jsx");
    });

    test("delete command shows 'Deleting {filename}'", () => {
      expect(getToolLabel("str_replace_editor", { command: "delete", path: "/App.jsx" }))
        .toBe("Deleting App.jsx");
    });

    test("extracts filename from nested path", () => {
      expect(getToolLabel("str_replace_editor", { command: "create", path: "/src/components/ui/Button.tsx" }))
        .toBe("Creating Button.tsx");
    });

    test("unknown command with path falls back to 'Working on {filename}'", () => {
      expect(getToolLabel("str_replace_editor", { command: "unknown", path: "/App.jsx" }))
        .toBe("Working on App.jsx");
    });

    test("no args falls back to tool name", () => {
      expect(getToolLabel("str_replace_editor", {})).toBe("str_replace_editor");
    });
  });

  describe("file_manager", () => {
    test("rename command shows 'Renaming {old} → {new}'", () => {
      expect(getToolLabel("file_manager", { command: "rename", path: "/Old.jsx", new_path: "/New.jsx" }))
        .toBe("Renaming Old.jsx → New.jsx");
    });

    test("delete command shows 'Deleting {filename}'", () => {
      expect(getToolLabel("file_manager", { command: "delete", path: "/App.jsx" }))
        .toBe("Deleting App.jsx");
    });
  });

  test("unknown tool name returns tool name as-is", () => {
    expect(getToolLabel("unknown_tool", {})).toBe("unknown_tool");
  });
});

describe("ToolInvocationDisplay", () => {
  test("shows spinner when in progress", () => {
    const { container } = render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", { command: "create", path: "/App.jsx" })}
      />
    );
    expect(container.querySelector(".animate-spin")).toBeDefined();
    expect(container.querySelector(".bg-emerald-500")).toBeNull();
  });

  test("shows done indicator when result is available", () => {
    const { container } = render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", { command: "create", path: "/App.jsx" }, "result")}
      />
    );
    expect(container.querySelector(".bg-emerald-500")).toBeDefined();
    expect(container.querySelector(".animate-spin")).toBeNull();
  });

  test("displays 'Creating {filename}' for str_replace_editor create", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", { command: "create", path: "/components/Button.jsx" })}
      />
    );
    expect(screen.getByText("Creating Button.jsx")).toBeDefined();
  });

  test("displays 'Editing {filename}' for str_replace_editor str_replace", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", { command: "str_replace", path: "/components/Card.jsx" })}
      />
    );
    expect(screen.getByText("Editing Card.jsx")).toBeDefined();
  });

  test("displays 'Reading {filename}' for str_replace_editor view", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", { command: "view", path: "/App.jsx" })}
      />
    );
    expect(screen.getByText("Reading App.jsx")).toBeDefined();
  });

  test("displays 'Deleting {filename}' for str_replace_editor delete", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", { command: "delete", path: "/App.jsx" })}
      />
    );
    expect(screen.getByText("Deleting App.jsx")).toBeDefined();
  });

  test("displays 'Renaming {old} → {new}' for file_manager rename", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("file_manager", { command: "rename", path: "/Old.jsx", new_path: "/New.jsx" })}
      />
    );
    expect(screen.getByText("Renaming Old.jsx → New.jsx")).toBeDefined();
  });

  test("displays 'Deleting {filename}' for file_manager delete", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("file_manager", { command: "delete", path: "/Utils.ts" })}
      />
    );
    expect(screen.getByText("Deleting Utils.ts")).toBeDefined();
  });

  test("falls back to tool name when args are empty", () => {
    render(
      <ToolInvocationDisplay
        toolInvocation={makeToolInvocation("str_replace_editor", {})}
      />
    );
    expect(screen.getByText("str_replace_editor")).toBeDefined();
  });
});
