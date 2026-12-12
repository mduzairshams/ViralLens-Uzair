import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  createSimplePdfBuffer,
  getTestSupabaseAdmin,
} from "./helpers/test-setup";

const testEmail = `e2e-${randomUUID()}@virallens.test`;
const testPassword = `TestPass!${randomUUID().slice(0, 8)}`;
let testUserId = "";

test.describe("ViralLens Full End-to-End User Journey", () => {
  test.beforeAll(async () => {
    const supabase = getTestSupabaseAdmin();
    const { data, error } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: "E2E Test User" },
    });

    if (error || !data.user) {
      throw new Error(`Failed to create E2E test user: ${error?.message}`);
    }
    testUserId = data.user.id;
  });

  test.afterAll(async () => {
    if (!testUserId) return;
    const supabase = getTestSupabaseAdmin();
    // Clean up any leftover storage objects for this test user before deleting user
    const { data: files } = await supabase.storage
      .from("user-documents")
      .list(testUserId);
    if (files && files.length > 0) {
      await supabase.storage
        .from("user-documents")
        .remove(files.map((f) => `${testUserId}/${f.name}`));
    }
    await supabase.auth.admin.deleteUser(testUserId);
  });

  test("public landing page renders at /, protected routes redirect to /login, and API rejects unauthorized calls", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: "Your documents hold answers. Find them.",
      })
    ).toBeVisible();

    await page.goto("/documents");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/chat");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login/);

    const meRes = await request.get("http://localhost:5000/api/auth/me");
    expect(meRes.status()).toBe(401);

    const chatRes = await request.post("http://localhost:5000/api/chat", {
      data: { message: "Unauthorized" },
    });
    expect(chatRes.status()).toBe(401);
  });

  test("invalid login shows error, valid login persists across reload, upload/process/chat/citations/delete work end-to-end", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Invalid login attempt
    await page.goto("/login");
    await page.getByLabel("Email").fill(testEmail);
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword123!");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page.getByText(/invalid login credentials/i)).toBeVisible();

    // 2. Valid login
    await page.getByLabel("Password", { exact: true }).fill(testPassword);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("Your research workspace")).toBeVisible();

    // 3. Session persistence after reload
    await page.reload();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("Your research workspace")).toBeVisible();

    // 4. Document upload & non-PDF rejection
    await page.goto("/documents");
    const fileInput = page.locator('input[type="file"]');

    await fileInput.setInputFiles({
      name: "invalid.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not a pdf", "utf8"),
    });
    await expect(
      page.getByText(/Choose a file with a \.pdf extension/i)
    ).toBeVisible();

    const pdfBuffer = createSimplePdfBuffer(
      "Zelvora Quantum Project achieved 98 percent accuracy in Q3 2026 under lead engineer Maya Lin."
    );
    await fileInput.setInputFiles({
      name: "zelvora-q3-report.pdf",
      mimeType: "application/pdf",
      buffer: pdfBuffer,
    });
    await page.getByRole("button", { name: /upload pdf/i }).click();

    await expect(page.getByText("zelvora-q3-report.pdf")).toBeVisible();
    await expect(page.getByText("Ready for retrieval")).toBeVisible({
      timeout: 60_000,
    });

    // 5. RAG Chat with live Gemini + pgvector + clickable inline citation
    await page.goto("/chat");
    await expect(
      page.getByText("Ask a question about your documents")
    ).toBeVisible();

    const composer = page.getByPlaceholder(/ask a question/i);
    await composer.fill(
      "What accuracy did the Zelvora Quantum Project achieve and who was the lead engineer?"
    );
    await composer.press("Enter");

    // Wait for assistant response and inline [Source 1] button
    const inlineCitation = page
      .getByRole("button", { name: /Open Source 1: zelvora-q3-report\.pdf/i })
      .first();
    await expect(inlineCitation).toBeVisible({ timeout: 45_000 });

    // Click inline citation and verify drawer
    await inlineCitation.click();
    const dialog = page.getByRole("dialog", {
      name: /Source preview for zelvora-q3-report\.pdf/i,
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Source 1")).toBeVisible();
    await expect(dialog.getByText(/Page 1/)).toBeVisible();
    await expect(dialog.getByText(/Cited excerpt/)).toBeVisible();
    await dialog.getByRole("button", { name: "Close source preview" }).click();
    await expect(dialog).toBeHidden();

    // 6. Follow-up question & conversation persistence across reload
    await composer.fill("In which quarter did this happen?");
    await composer.press("Enter");
    await expect(page.getByText(/Q3 2026/i).first()).toBeVisible({
      timeout: 45_000,
    });

    await page.reload();
    await page.getByRole("button", { name: /History/i }).click();
    await expect(
      page.getByRole("button", { name: /Delete conversation/i }).first()
    ).toBeVisible();

    // 7. Delete conversation
    await page
      .getByRole("button", { name: /Delete conversation/i })
      .first()
      .click();
    await expect(
      page.getByText("No conversations yet. Ask a question to start one.")
    ).toBeVisible();
    await page.getByRole("button", { name: "Close conversation history" }).click();

    // 8. Check Settings System Connection Status
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "System Connection Status" })
    ).toBeVisible();
    await expect(page.getByText(/Connected · ViralLens API is running/i)).toBeVisible();

    // 9. Delete document
    await page.goto("/documents");
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: /Delete zelvora-q3-report\.pdf/i })
      .click();
    await expect(page.getByText("No documents yet")).toBeVisible();

    // 10. Logout via Account menu
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
