import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import "@testing-library/jest-dom";

let auth: { user: { role: string } | null; isLoading: boolean } = { user: null, isLoading: false };
vi.mock("../context/AuthContext", () => ({ useAuth: () => auth }));

import { HomeRoute } from "../components/HomeRoute";

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<HomeRoute landing={<p>Marketing landing</p>} />} />
        <Route path="/dashboard" element={<p>Student dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  auth = { user: null, isLoading: false };
});

describe("HomeRoute", () => {
  it("sends a signed-in student to the dashboard", () => {
    auth = { user: { role: "STUDENT" }, isLoading: false };
    renderAt();
    expect(screen.getByText("Student dashboard")).toBeInTheDocument();
  });

  it("shows the landing page to signed-out visitors without waiting", () => {
    auth = { user: null, isLoading: true };
    renderAt();
    expect(screen.getByText("Marketing landing")).toBeInTheDocument();
  });

  it("holds a splash, not the landing page, while a stored session is checked", () => {
    localStorage.setItem("token", "t");
    localStorage.setItem("user", "{}");
    auth = { user: null, isLoading: true };
    renderAt();
    expect(screen.queryByText("Marketing landing")).not.toBeInTheDocument();
    expect(screen.getByText(/opening your dashboard/i)).toBeInTheDocument();
  });

  it("leaves other roles on the landing page", () => {
    auth = { user: { role: "UNIVERSITY" }, isLoading: false };
    renderAt();
    expect(screen.getByText("Marketing landing")).toBeInTheDocument();
    auth = { user: { role: "ADMIN" }, isLoading: false };
    renderAt();
    expect(screen.getAllByText("Marketing landing").length).toBeGreaterThan(0);
  });
});
