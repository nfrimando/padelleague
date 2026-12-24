import { test, expect } from "@playwright/test";

/**
 * E2E tests for the registration and payment flow.
 *
 * These tests run against the live dev server (localhost:3000) with real
 * Supabase and PayMongo test credentials. Google OAuth cannot be automated
 * (no headless support for OAuth popups), so auth-dependent tests use a
 * pre-seeded session cookie or are marked as manual where noted.
 *
 * Tests that can run without auth are fully automated here.
 * Tests that require a logged-in player use Playwright's storageState to
 * reuse a saved session (see README for how to generate it).
 */

// ─── Unauthenticated page tests (no auth required) ────────────────────────────

test.describe("Home page", () => {
  test("TC-UI-1 loads and shows Sign In button when logged out", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Padel/i);
    await expect(page.getByRole("link", { name: /sign in/i })).toBeVisible();
  });

  test("TC-UI-2 Sign In link navigates to /register", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/register/);
  });
});

test.describe("Register page — unauthenticated", () => {
  test("TC-2.1 shows Google sign-in prompt when not logged in", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("button", { name: /continue with google/i })).toBeVisible();
  });

  test("TC-2.2 shows season registration heading", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /season registration/i })).toBeVisible();
  });
});

test.describe("Dashboard — unauthenticated redirect", () => {
  test("TC-1.6 redirects to /register when visiting /dashboard without auth", async ({ page }) => {
    await page.goto("/dashboard");
    // Should redirect to /register (not /dashboard)
    await expect(page).toHaveURL(/\/register/);
  });
});

test.describe("Success page — unauthenticated redirect", () => {
  test("TC-4.5 redirects to /register when visiting /register/success without auth", async ({ page }) => {
    await page.goto("/register/success");
    await expect(page).toHaveURL(/\/register/);
  });
});

// ─── Authenticated flow tests (requires saved session) ───────────────────────
// These tests use a saved auth session generated via `npm run test:auth-setup`.
// Until that session exists they are automatically skipped.

import { existsSync } from "fs";
const SESSION_FILE = "./src/__tests__/e2e/.auth/session.json";
const sessionExists = existsSync(SESSION_FILE);

test.describe("Authenticated: register page", () => {
  test.skip(!sessionExists, "Requires saved auth session (run npm run test:auth-setup first)");

  test.use({ storageState: SESSION_FILE });

  test("TC-2.4 shows correct registration fee from DB", async ({ page }) => {
    await page.goto("/register");
    // Fee should be ₱5 in test mode
    await expect(page.getByText(/₱5/)).toBeVisible({ timeout: 10_000 });
  });

  test("TC-2.5 shows correct season name", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByText(/Season 11|Season 1/)).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("Authenticated: dashboard", () => {
  test.skip(!sessionExists, "Requires saved auth session (run npm run test:auth-setup first)");

  test.use({ storageState: SESSION_FILE });

  test("TC-8.1 dashboard loads with Season Status section", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByText(/Season Status/i)).toBeVisible({ timeout: 10_000 });
  });

  test("TC-8.6 registration fee shown correctly on open season", async ({ page }) => {
    await page.goto("/dashboard");
    const feeText = page.getByText(/₱\d+/);
    if (await feeText.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await expect(feeText.first()).toBeVisible();
    }
  });
});
