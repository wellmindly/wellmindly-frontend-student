import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";
import { AxiosError } from "axios";

vi.mock("../lib/prefetch", () => ({ prefetchDashboard: vi.fn(), loadDashboard: vi.fn() }));

import api from "../services/api";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { setMemoryToken } from "../lib/sessionToken";
import { clearSessionEndedNotice, endSession } from "../lib/sessionExpiry";
import { expectNextSession, rememberNextSession } from "../lib/nextSessionHint";

/* A shared phone must not keep a "had a counselor session" flag after the
   student signs out or the session ends, whichever path ends it. */

const KEY = "wm_next_session_hint";
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "");
const jwt = (exp = Math.floor(Date.now() / 1000) + 3600) =>
  `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "s1", role: "STUDENT", exp })}.sig`;
const USER = { id: "s1", email: "s@example.test", firstName: "Casey", role: "STUDENT" };

function signInWithHint(token = jwt()) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(USER));
  rememberNextSession(true);
  expect(expectNextSession()).toBe(true);
}

/** Answer /auth/me with `status` (200 echoes the user). */
function serveMe(status: number) {
  api.defaults.adapter = async (config) => {
    const response = { status, statusText: "", headers: {}, config, data: { user: USER } };
    if (status >= 400) throw new AxiosError("failed", "ERR_BAD_REQUEST", config, {}, response);
    return response;
  };
}

let auth: ReturnType<typeof useAuth> | null = null;
function Probe() {
  auth = useAuth();
  return null;
}
const mount = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );

const originalAdapter = api.defaults.adapter;
beforeEach(() => {
  localStorage.clear();
  setMemoryToken(null);
  clearSessionEndedNotice();
  auth = null;
});
afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("the next-session hint is cleared whenever the session ends", () => {
  it("on Sign out", async () => {
    serveMe(200);
    signInWithHint();
    mount();
    await waitFor(() => expect(auth?.isAuthenticated).toBe(true));
    act(() => auth!.logout());
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("when the server ends the session (a 401 seen by the API client)", async () => {
    serveMe(200);
    signInWithHint();
    mount();
    await waitFor(() => expect(auth?.isAuthenticated).toBe(true));
    act(() => endSession());
    await waitFor(() => expect(auth?.isAuthenticated).toBe(false));
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("when /auth/me no longer accepts the stored token", async () => {
    serveMe(401);
    signInWithHint();
    mount();
    await waitFor(() => expect(localStorage.getItem("token")).toBeNull());
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("when the stored token has expired by the next launch", async () => {
    serveMe(200);
    signInWithHint(jwt(Math.floor(Date.now() / 1000) - 60));
    mount();
    await waitFor(() => expect(auth?.isLoading).toBe(false));
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("is kept while the session goes on", async () => {
    serveMe(200);
    signInWithHint();
    mount();
    await waitFor(() => expect(auth?.isAuthenticated).toBe(true));
    expect(expectNextSession()).toBe(true);
  });
});
