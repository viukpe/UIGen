"use client";

import { Loader2 } from "lucide-react";
import type { ToolInvocation } from "ai";

function getFileName(path: string): string {
  return path.split("/").pop() || path;
}

export function getToolLabel(toolName: string, args: Record<string, unknown>): string {
  const path = typeof args.path === "string" ? args.path : "";
  const fileName = path ? getFileName(path) : "";

  if (toolName === "str_replace_editor") {
    switch (args.command) {
      case "create": return `Creating ${fileName}`;
      case "str_replace":
      case "insert": return `Editing ${fileName}`;
      case "view": return `Reading ${fileName}`;
      case "delete": return `Deleting ${fileName}`;
      default: return fileName ? `Working on ${fileName}` : toolName;
    }
  }

  if (toolName === "file_manager") {
    switch (args.command) {
      case "rename": {
        const newPath = typeof args.new_path === "string" ? args.new_path : "";
        const newFileName = newPath ? getFileName(newPath) : "";
        return `Renaming ${fileName} → ${newFileName}`;
      }
      case "delete": return `Deleting ${fileName}`;
      default: return fileName ? `Working on ${fileName}` : toolName;
    }
  }

  return toolName;
}

interface Props {
  toolInvocation: ToolInvocation;
}

export function ToolInvocationDisplay({ toolInvocation }: Props) {
  const { state, toolName } = toolInvocation;
  const args = (toolInvocation.args ?? {}) as Record<string, unknown>;
  const label = getToolLabel(toolName, args);
  const isDone = state === "result";

  return (
    <div className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 bg-neutral-50 rounded-lg text-xs border border-neutral-200">
      {isDone ? (
        <div className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
      ) : (
        <Loader2 className="w-3 h-3 animate-spin text-blue-600 flex-shrink-0" />
      )}
      <span className="text-neutral-700">{label}</span>
    </div>
  );
}
