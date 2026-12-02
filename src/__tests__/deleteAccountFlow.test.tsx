import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const post = vi.fn();
const del = vi.fn();
vi.mock("../services/api", () => ({
  default: { post: (...a: unknown[]) => post(...a), delete: (...a: unknown[]) => del(...a) },
  apiErrorMessage: (e: { response?: { data?: { error?: string } } }, fallback: string) =>
    e?.response?.data?.error ?? fallback,
}));

import { DeleteAccountFlow } from "../components/dashboard/DeleteAccountFlow";

function setup() {
  const onDeleted = vi.fn();
  const onClose = vi.fn();
  render(<DeleteAccountFlow open email="Sam@Test.com" onClose={onClose} onDeleted={onDeleted} />);
  return { onDeleted, onClose };
}

describe("in-app account deletion", () => {
  beforeEach(() => {
    post.mockReset();
    del.mockReset();
  });

  it("emails a code first and deletes nothing until the code is confirmed", async () => {
    post.mockResolvedValue({ data: {} });
    const { onDeleted } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    await screen.findByLabelText("Verification code");
    expect(post).toHaveBeenCalledWith("/auth/delete-account/send-otp", { email: "sam@test.com" }, { timeout: 30_000 });
    expect(post).toHaveBeenCalledTimes(1);
    expect(del).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("confirms with the code and then reports the account deleted", async () => {
    post.mockResolvedValue({ data: {} });
    const { onDeleted } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    fireEvent.change(await screen.findByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete My Account" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(post).toHaveBeenLastCalledWith("/auth/delete-account/confirm", { email: "sam@test.com", otp: "123456" });
    expect(del).not.toHaveBeenCalled();
  });

  it("shows the throttle message on 429 and stays signed in", async () => {
    post.mockRejectedValue({ response: { status: 429, data: { error: "x" } } });
    const { onDeleted } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(await screen.findByText("Too many codes requested. Please wait 15 minutes and try again.")).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("keeps the account and shows the error for a wrong code", async () => {
    post.mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce({ response: { status: 400, data: { error: "Invalid verification code" } } });
    const { onDeleted } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    fireEvent.change(await screen.findByLabelText("Verification code"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete My Account" }));
    expect(await screen.findByText("Invalid verification code")).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
