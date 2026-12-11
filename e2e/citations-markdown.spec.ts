import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { getTestSupabaseAdmin } from "./helpers/test-setup";

const testEmail = `e2e-md-${randomUUID()}@virallens.test`;
const testPassword = `TestPass!${randomUUID().slice(0, 8)}`;
let testUserId = "";

const DOC_1_ID = "11111111-1111-4111-8111-111111111111";
const DOC_2_ID = "22222222-2222-4222-8222-222222222222";
const CONV_ID = "33333333-3333-4333-8333-333333333333";

test.describe("Phase 6 Markdown & Inline Citation Browser Interactions", () => {
  test.beforeAll(async () => {
    const supabase = getTestSupabaseAdmin();
    const { data, error } = await supabase.auth.admin.createUser({
      email: testEmail,
      password: testPassword,
      email_confirm: true,
      user_metadata: { full_name: "Citation Tester" },
    });
    if (error || !data.user) {
      throw new Error(`Failed to create citation test user: ${error?.message}`);
    }
    testUserId = data.user.id;
  });

  test.afterAll(async () => {
    if (!testUserId) return;
    await getTestSupabaseAdmin().auth.admin.deleteUser(testUserId);
  });

  test("renders escaped Markdown, tables, lists, XSS-safe links, and opens/caches exact source previews on inline citation clicks", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // Sign in with real Supabase Auth
    await page.goto("/login");
    await page.getByLabel("Email").fill(testEmail);
    await page.getByLabel("Password", { exact: true }).fill(testPassword);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/$/);

    let doc1ChunkRequests = 0;

    // Intercept API calls for deterministic Phase 6 Markdown & citation testing
    await page.route("**/api/documents", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            maxFileSizeBytes: 20 * 1024 * 1024,
            documents: [
              {
                id: DOC_1_ID,
                filename: "uzair-profile.pdf",
                mimeType: "application/pdf",
                fileSize: 10240,
                status: "ready",
                processingError: null,
                processingStartedAt: null,
                pagesCount: 2,
                chunksCount: 2,
                embeddingsCount: 2,
                embeddingModel: "gemini-embedding-001",
                pagesWithoutText: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              {
                id: DOC_2_ID,
                filename: "employment-offer.pdf",
                mimeType: "application/pdf",
                fileSize: 8192,
                status: "ready",
                processingError: null,
                processingStartedAt: null,
                pagesCount: 1,
                chunksCount: 1,
                embeddingsCount: 1,
                embeddingModel: "gemini-embedding-001",
                pagesWithoutText: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route("**/api/conversations", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, conversations: [] }),
      });
    });

    await page.route(`**/api/documents/${DOC_1_ID}/chunks*`, async (route) => {
      doc1ChunkRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          total: 2,
          limit: 10,
          offset: 0,
          chunks: [
            {
              id: "chunk-1",
              chunkIndex: 0,
              content:
                "Mohammed Uzair Shams is a Full Stack Developer specializing in TypeScript and Next.js.",
              pageStart: 1,
              pageEnd: 1,
              metadata: {},
              createdAt: new Date().toISOString(),
            },
            {
              id: "chunk-99",
              chunkIndex: 1,
              content: "Unrelated appendix note.",
              pageStart: 2,
              pageEnd: 2,
              metadata: {},
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await page.route(`**/api/documents/${DOC_2_ID}/chunks*`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          total: 1,
          limit: 10,
          offset: 0,
          chunks: [
            {
              id: "chunk-2",
              chunkIndex: 0,
              content:
                "Joined Zelvora Technologies Pvt. Ltd, Hyderabad as Full Stack Developer in February 2026.",
              pageStart: 1,
              pageEnd: 1,
              metadata: {},
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    const mockSources = [
      {
        chunkId: "chunk-1",
        documentId: DOC_1_ID,
        filename: "uzair-profile.pdf",
        chunkIndex: 0,
        pageStart: 1,
        pageEnd: 1,
        excerpt: "Mohammed Uzair Shams is a Full Stack Developer.",
        similarity: 0.94,
      },
      {
        chunkId: "chunk-2",
        documentId: DOC_2_ID,
        filename: "employment-offer.pdf",
        chunkIndex: 0,
        pageStart: 1,
        pageEnd: 1,
        excerpt:
          "Joined Zelvora Technologies Pvt. Ltd, Hyderabad in February 2026.",
        similarity: 0.91,
      },
    ];

    const assistantMarkdown = [
      "### Career Summary",
      "",
      "Mohammed Uzair Shams is a **Full Stack Developer** [Source 1, Source 2]. He works at \\*\\*Zelvora Technologies Pvt. Ltd, Hyderabad\\*\\* from February 2026 [Source 2].",
      "",
      "- Primary role: *Full Stack Developer* [Source 1]",
      "- Invalid ref should not link: [Source 99]",
      "",
      "| Field | Value |",
      "| --- | --- |",
      "| Company | Zelvora Technologies |",
      "",
      'Safe check: <script>window.__xss=true</script> and [bad](javascript:alert(1))',
    ].join("\n");

    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          conversation: {
            id: CONV_ID,
            title: "Who is Uzair?",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          userMessage: {
            id: "msg-user-1",
            conversationId: CONV_ID,
            role: "user",
            content: "Who is Uzair?",
            sources: [],
            createdAt: new Date().toISOString(),
          },
          assistantMessage: {
            id: "msg-assistant-1",
            conversationId: CONV_ID,
            role: "assistant",
            content: assistantMarkdown,
            sources: mockSources,
            createdAt: new Date().toISOString(),
          },
          sources: mockSources,
        }),
      });
    });

    await page.goto("/chat");
    const composer = page.getByPlaceholder(/ask a question/i);
    await composer.fill("Who is Uzair?");
    await composer.press("Enter");

    // 1. Verify escaped Markdown rendered as <strong>, not literal \*\*
    await expect(
      page.locator("strong", {
        hasText: "Zelvora Technologies Pvt. Ltd, Hyderabad",
      })
    ).toBeVisible();
    await expect(page.getByText("\\*\\*")).toHaveCount(0);

    // 2. Verify headings, lists, and tables
    await expect(
      page.getByRole("heading", { name: "Career Summary" })
    ).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "Zelvora Technologies" })
    ).toBeVisible();

    // 3. Verify malicious HTML & javascript: link neutralization
    const xssTriggered = await page.evaluate(
      () => (window as unknown as { __xss?: boolean }).__xss === true
    );
    expect(xssTriggered).toBe(false);
    await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);

    // 4. Verify invalid citation [Source 99] is NOT a clickable button
    await expect(
      page.getByRole("button", { name: /Open Source 99/i })
    ).toHaveCount(0);

    // 5. Click [Source 1] inline citation and verify preview drawer
    const source1Buttons = page.getByRole("button", {
      name: "Open Source 1: uzair-profile.pdf, Page 1",
    });
    await expect(source1Buttons).toHaveCount(2); // repeated citation
    await source1Buttons.first().click();

    const dialog1 = page.getByRole("dialog", {
      name: "Source preview for uzair-profile.pdf",
    });
    await expect(dialog1).toBeVisible();
    await expect(dialog1.getByText("Source 1")).toBeVisible();
    await expect(dialog1.getByText("Referenced: Page 1 · Chunk 1")).toBeVisible();
    await expect(
      dialog1.getByText("Mohammed Uzair Shams is a Full Stack Developer.")
    ).toBeVisible();
    // Should NOT show document 2's content inside document 1's preview
    await expect(
      dialog1.getByText("Joined Zelvora Technologies Pvt. Ltd, Hyderabad as Full Stack Developer in February 2026.")
    ).toHaveCount(0);

    await dialog1.getByRole("button", { name: "Close source preview" }).click();
    await expect(dialog1).toBeHidden();

    // 6. Click repeated [Source 1] -> verify chunk cache prevents duplicate API request
    await source1Buttons.nth(1).click();
    await expect(dialog1).toBeVisible();
    expect(doc1ChunkRequests).toBe(1);
    await dialog1.getByRole("button", { name: "Close source preview" }).click();

    // 7. Click [Source 2] -> verify second document preview opens
    const source2Buttons = page.getByRole("button", {
      name: "Open Source 2: employment-offer.pdf, Page 1",
    });
    await expect(source2Buttons).toHaveCount(2);
    await source2Buttons.first().click();

    const dialog2 = page.getByRole("dialog", {
      name: "Source preview for employment-offer.pdf",
    });
    await expect(dialog2).toBeVisible();
    await expect(dialog2.getByText("Source 2")).toBeVisible();
    await expect(
      dialog2.getByText("Joined Zelvora Technologies Pvt. Ltd, Hyderabad in February 2026.")
    ).toBeVisible();
    await dialog2.getByRole("button", { name: "Close source preview" }).click();
  });
});
