# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# First-time setup (install deps, generate Prisma client, run migrations)
npm run setup

# Development server (uses Turbopack + Node.js compat shim)
npm run dev

# Build for production
npm run build

# Run all tests
npm test

# Run a single test file
npx vitest run src/lib/__tests__/file-system.test.ts

# Lint
npm run lint

# Reset database (destructive)
npm run db:reset
```

> **Note:** All scripts prepend `NODE_OPTIONS='--require ./node-compat.cjs'` — this is a Node.js 25+ Web Storage SSR compatibility fix. Do not remove it.

## Architecture Overview

UIGen is a Next.js 15 App Router application that generates React components via AI (Anthropic Claude) and renders them in a sandboxed live preview, all without writing files to disk.

### Core Concepts

**Virtual File System** (`src/lib/file-system.ts`)
All generated code lives in an in-memory `VirtualFileSystem` class. Files are never written to disk. The VFS is serialized to JSON and stored in the `Project.data` database column. State is distributed via `FileSystemContext` (`src/lib/contexts/file-system-context.tsx`).

**AI Tool Integration** (`src/app/api/chat/route.ts`)
The chat API uses Vercel AI SDK's `streamText()` with two tools:
- `str_replace_editor` (`src/lib/tools/str-replace.ts`) — creates/edits files via string replacement
- `file_manager` (`src/lib/tools/file-manager.ts`) — renames and deletes files

Both tools call back into `FileSystemContext` to update state. The system prompt lives in `src/lib/prompts/generation.tsx`.

**Preview Rendering** (`src/components/preview/PreviewFrame.tsx`)
Files from the VFS are transformed by `src/lib/transform/jsx-transformer.ts` using Babel Standalone, then injected into a sandboxed iframe as HTML with an import map. The preview re-renders whenever `refreshTrigger` changes in the file system context.

**Provider Fallback** (`src/lib/provider.ts`)
If `ANTHROPIC_API_KEY` is not set, a `MockLanguageModel` generates static sample components. This allows the app to run without an API key.

**Authentication** (`src/lib/auth.ts`, `src/actions/index.ts`)
JWT-based sessions stored in httpOnly cookies, using `jose` for signing and `bcrypt` for password hashing. Server actions handle sign-up/sign-in/sign-out. `src/middleware.ts` protects authenticated routes.

**Anonymous Work Migration** (`src/lib/anon-work-tracker.ts`, `src/hooks/use-auth.ts`)
Anonymous projects are tracked in localStorage. On sign-in, `useAuth` migrates anonymous work to the newly authenticated user's account.

### Data Flow

```
User prompt → ChatInterface → POST /api/chat
  → streamText() with Claude
  → Tool calls (str_replace_editor / file_manager)
  → FileSystemContext update
  → PreviewFrame re-renders (Babel transform → iframe)
  → Project saved to SQLite via Prisma (if authenticated)
```

### Key File Locations

| Concern | Path |
|---|---|
| Chat API endpoint | `src/app/api/chat/route.ts` |
| System prompt | `src/lib/prompts/generation.tsx` |
| Virtual file system | `src/lib/file-system.ts` |
| File system state | `src/lib/contexts/file-system-context.tsx` |
| Chat state | `src/lib/contexts/chat-context.tsx` |
| JSX → HTML transform | `src/lib/transform/jsx-transformer.ts` |
| Auth server actions | `src/actions/index.ts` |
| Database schema | `prisma/schema.prisma` (**reference this first** to understand stored data structure) |
| Main UI layout | `src/app/main-content.tsx` |

### Testing

Tests use Vitest with jsdom and `@testing-library/react`. Test files are colocated in `__tests__/` directories next to the code they test. Config is in `vitest.config.mts`.

### Code Style

Use comments sparingly. Only comment on complex or non-obvious code.

### Styling & Components

- Tailwind CSS v4 (PostCSS plugin, no `tailwind.config.js`)
- shadcn/ui components in `src/components/ui/` (new-york style, Radix UI primitives)
- Path alias `@/*` maps to `src/*`
