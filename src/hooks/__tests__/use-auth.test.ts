import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import { useAuth } from "@/hooks/use-auth";
import * as actions from "@/actions";
import * as anonTracker from "@/lib/anon-work-tracker";
import * as getProjectsModule from "@/actions/get-projects";
import * as createProjectModule from "@/actions/create-project";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/actions", () => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: vi.fn(),
  clearAnonWork: vi.fn(),
}));

vi.mock("@/actions/get-projects", () => ({
  getProjects: vi.fn(),
}));

vi.mock("@/actions/create-project", () => ({
  createProject: vi.fn(),
}));

// Deferred promise helper for testing intermediate loading state
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const SUCCESS = { success: true } as const;
const FAILURE = { success: false, error: "Invalid credentials" } as const;
const MOCK_PROJECT = { id: "proj-123", name: "Test", createdAt: new Date(), updatedAt: new Date() };
const ANON_WORK = {
  messages: [{ id: "1", role: "user", content: "Hello" }],
  fileSystemData: { "/App.jsx": { type: "file", content: "export default () => <div/>" } },
};

describe("useAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);
    vi.mocked(getProjectsModule.getProjects).mockResolvedValue([]);
    vi.mocked(createProjectModule.createProject).mockResolvedValue(MOCK_PROJECT as any);
  });

  afterEach(() => {
    cleanup();
  });

  // ─── Initial state ───────────────────────────────────────────────────────────

  describe("initial state", () => {
    test("isLoading starts as false", () => {
      const { result } = renderHook(() => useAuth());
      expect(result.current.isLoading).toBe(false);
    });

    test("exposes signIn, signUp, and isLoading", () => {
      const { result } = renderHook(() => useAuth());
      expect(typeof result.current.signIn).toBe("function");
      expect(typeof result.current.signUp).toBe("function");
      expect(typeof result.current.isLoading).toBe("boolean");
    });
  });

  // ─── signIn ──────────────────────────────────────────────────────────────────

  describe("signIn", () => {
    describe("action delegation", () => {
      test("calls signInAction with the provided credentials", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(actions.signIn).toHaveBeenCalledOnce();
        expect(actions.signIn).toHaveBeenCalledWith("user@example.com", "secret123");
      });

      test("returns the result from signInAction on success", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        let returnValue: any;
        await act(async () => {
          returnValue = await result.current.signIn("user@example.com", "secret123");
        });

        expect(returnValue).toEqual(SUCCESS);
      });

      test("returns the result from signInAction on failure", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        let returnValue: any;
        await act(async () => {
          returnValue = await result.current.signIn("user@example.com", "wrongpass");
        });

        expect(returnValue).toEqual(FAILURE);
      });
    });

    describe("loading state", () => {
      test("isLoading is true while the action is in flight", async () => {
        const { promise, resolve } = deferred<typeof FAILURE>();
        vi.mocked(actions.signIn).mockReturnValueOnce(promise);

        const { result } = renderHook(() => useAuth());
        expect(result.current.isLoading).toBe(false);

        let call: Promise<any>;
        act(() => {
          call = result.current.signIn("user@example.com", "secret123");
        });

        expect(result.current.isLoading).toBe(true);

        await act(async () => {
          resolve(FAILURE);
          await call;
        });

        expect(result.current.isLoading).toBe(false);
      });

      test("isLoading resets to false after a successful sign-in", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(result.current.isLoading).toBe(false);
      });

      test("isLoading resets to false after a failed sign-in", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "wrongpass"));

        expect(result.current.isLoading).toBe(false);
      });

      test("isLoading resets to false even if signInAction throws", async () => {
        vi.mocked(actions.signIn).mockRejectedValue(new Error("Network error"));

        const { result } = renderHook(() => useAuth());
        await act(async () => {
          await result.current.signIn("user@example.com", "secret123").catch(() => {});
        });

        expect(result.current.isLoading).toBe(false);
      });
    });

    describe("post-sign-in: anon work migration", () => {
      test("creates a project from anon work when messages exist", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(ANON_WORK);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(createProjectModule.createProject).toHaveBeenCalledOnce();
        expect(createProjectModule.createProject).toHaveBeenCalledWith({
          name: expect.stringContaining("Design from"),
          messages: ANON_WORK.messages,
          data: ANON_WORK.fileSystemData,
        });
      });

      test("clears anon work after migrating to a project", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(ANON_WORK);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(anonTracker.clearAnonWork).toHaveBeenCalledOnce();
      });

      test("routes to the newly created project after migrating anon work", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(ANON_WORK);
        vi.mocked(createProjectModule.createProject).mockResolvedValue(MOCK_PROJECT as any);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });

      test("does not fetch existing projects when anon work is present", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(ANON_WORK);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(getProjectsModule.getProjects).not.toHaveBeenCalled();
      });
    });

    describe("post-sign-in: anon work edge cases", () => {
      test("falls through to projects path when anon work has no messages", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue({
          messages: [],
          fileSystemData: {},
        });
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(createProjectModule.createProject).not.toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });

      test("falls through to projects path when getAnonWorkData returns null", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(getProjectsModule.getProjects).toHaveBeenCalledOnce();
        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });
    });

    describe("post-sign-in: existing projects path", () => {
      test("routes to the most recent project when projects exist", async () => {
        const projects = [
          { id: "proj-latest", name: "Latest" },
          { id: "proj-older", name: "Older" },
        ];
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue(projects as any);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(mockPush).toHaveBeenCalledWith("/proj-latest");
        expect(createProjectModule.createProject).not.toHaveBeenCalled();
      });
    });

    describe("post-sign-in: no existing projects", () => {
      test("creates a new project when user has no projects", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(createProjectModule.createProject).toHaveBeenCalledOnce();
        expect(createProjectModule.createProject).toHaveBeenCalledWith({
          name: expect.stringContaining("New Design #"),
          messages: [],
          data: {},
        });
      });

      test("routes to the newly created blank project", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([]);
        vi.mocked(createProjectModule.createProject).mockResolvedValue(MOCK_PROJECT as any);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "secret123"));

        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });
    });

    describe("failed sign-in", () => {
      test("does not trigger post-sign-in logic on failure", async () => {
        vi.mocked(actions.signIn).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signIn("user@example.com", "wrongpass"));

        expect(anonTracker.getAnonWorkData).not.toHaveBeenCalled();
        expect(getProjectsModule.getProjects).not.toHaveBeenCalled();
        expect(createProjectModule.createProject).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
      });
    });
  });

  // ─── signUp ──────────────────────────────────────────────────────────────────

  describe("signUp", () => {
    describe("action delegation", () => {
      test("calls signUpAction with the provided credentials", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(actions.signUp).toHaveBeenCalledOnce();
        expect(actions.signUp).toHaveBeenCalledWith("newuser@example.com", "newpass123");
      });

      test("returns the result from signUpAction on success", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        let returnValue: any;
        await act(async () => {
          returnValue = await result.current.signUp("newuser@example.com", "newpass123");
        });

        expect(returnValue).toEqual(SUCCESS);
      });

      test("returns the result from signUpAction on failure", async () => {
        const registrationError = { success: false, error: "Email already registered" };
        vi.mocked(actions.signUp).mockResolvedValue(registrationError);

        const { result } = renderHook(() => useAuth());
        let returnValue: any;
        await act(async () => {
          returnValue = await result.current.signUp("existing@example.com", "pass1234");
        });

        expect(returnValue).toEqual(registrationError);
      });
    });

    describe("loading state", () => {
      test("isLoading is true while the action is in flight", async () => {
        const { promise, resolve } = deferred<typeof FAILURE>();
        vi.mocked(actions.signUp).mockReturnValueOnce(promise);

        const { result } = renderHook(() => useAuth());
        expect(result.current.isLoading).toBe(false);

        let call: Promise<any>;
        act(() => {
          call = result.current.signUp("newuser@example.com", "newpass123");
        });

        expect(result.current.isLoading).toBe(true);

        await act(async () => {
          resolve(FAILURE);
          await call;
        });

        expect(result.current.isLoading).toBe(false);
      });

      test("isLoading resets to false after successful sign-up", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(result.current.isLoading).toBe(false);
      });

      test("isLoading resets to false after failed sign-up", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(result.current.isLoading).toBe(false);
      });

      test("isLoading resets to false even if signUpAction throws", async () => {
        vi.mocked(actions.signUp).mockRejectedValue(new Error("Network error"));

        const { result } = renderHook(() => useAuth());
        await act(async () => {
          await result.current.signUp("newuser@example.com", "newpass123").catch(() => {});
        });

        expect(result.current.isLoading).toBe(false);
      });
    });

    describe("post-sign-up: anon work migration", () => {
      test("creates a project from anon work when messages exist", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(SUCCESS);
        vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(ANON_WORK);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(createProjectModule.createProject).toHaveBeenCalledWith({
          name: expect.stringContaining("Design from"),
          messages: ANON_WORK.messages,
          data: ANON_WORK.fileSystemData,
        });
        expect(anonTracker.clearAnonWork).toHaveBeenCalledOnce();
        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });
    });

    describe("post-sign-up: existing projects path", () => {
      test("routes to the most recent project when projects exist", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([MOCK_PROJECT as any]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });
    });

    describe("post-sign-up: no existing projects", () => {
      test("creates a new blank project and routes to it", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(SUCCESS);
        vi.mocked(getProjectsModule.getProjects).mockResolvedValue([]);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(createProjectModule.createProject).toHaveBeenCalledWith({
          name: expect.stringContaining("New Design #"),
          messages: [],
          data: {},
        });
        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_PROJECT.id}`);
      });
    });

    describe("failed sign-up", () => {
      test("does not trigger post-sign-up logic on failure", async () => {
        vi.mocked(actions.signUp).mockResolvedValue(FAILURE);

        const { result } = renderHook(() => useAuth());
        await act(() => result.current.signUp("newuser@example.com", "newpass123"));

        expect(anonTracker.getAnonWorkData).not.toHaveBeenCalled();
        expect(getProjectsModule.getProjects).not.toHaveBeenCalled();
        expect(createProjectModule.createProject).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
      });
    });
  });

  // ─── Independence of signIn / signUp ─────────────────────────────────────────

  describe("signIn and signUp are independent", () => {
    test("signIn does not call signUpAction", async () => {
      vi.mocked(actions.signIn).mockResolvedValue(FAILURE);

      const { result } = renderHook(() => useAuth());
      await act(() => result.current.signIn("user@example.com", "secret123"));

      expect(actions.signUp).not.toHaveBeenCalled();
    });

    test("signUp does not call signInAction", async () => {
      vi.mocked(actions.signUp).mockResolvedValue(FAILURE);

      const { result } = renderHook(() => useAuth());
      await act(() => result.current.signUp("newuser@example.com", "newpass123"));

      expect(actions.signIn).not.toHaveBeenCalled();
    });
  });
});
