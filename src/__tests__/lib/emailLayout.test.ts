import { describe, it, expect } from "vitest";
import { esc, emailLayout, memberFooter, adminFooter, detailsTable } from "@/lib/email/layout";

describe("esc", () => {
  it("escapes HTML special characters", () => {
    expect(esc(`<b>"Jo" & 'Co'</b>`)).toBe("&lt;b&gt;&quot;Jo&quot; &amp; &#39;Co&#39;&lt;/b&gt;");
  });
  it("turns null and undefined into empty text", () => {
    expect(esc(null)).toBe("");
    expect(esc(undefined)).toBe("");
    expect(esc(3.5)).toBe("3.5");
  });
});

describe("memberFooter", () => {
  it("has the member line and the unsubscribe link", () => {
    const html = memberFooter({ unsubscribeUrl: "https://x.test/u?a=1&b=2" });
    expect(html).toContain("You're receiving this because you're a Padel League PH member.");
    expect(html).toContain('href="https://x.test/u?a=1&amp;b=2"');
    expect(html).toContain(">Unsubscribe</a>");
    expect(html).not.toContain("all emails");
  });
  it("adds the all-emails link when given", () => {
    const html = memberFooter({ unsubscribeUrl: "u1", label: "Unsubscribe from match result emails", allUrl: "u2" });
    expect(html).toContain("Unsubscribe from match result emails");
    expect(html).toContain('href="u2"');
    expect(html).toContain("Unsubscribe from all emails");
  });
});

describe("adminFooter", () => {
  it("has no unsubscribe line", () => {
    expect(adminFooter("Check links.")).not.toContain("Unsubscribe");
    expect(adminFooter("Check links.")).toContain("Check links.");
  });
});

describe("detailsTable", () => {
  it("skips empty rows", () => {
    const html = detailsTable([["Team", "A"], null, false, ["Venue", "B"]]);
    expect(html.match(/<tr>/g)).toHaveLength(2);
    expect(html).toContain("Venue");
  });
});

describe("emailLayout", () => {
  it("renders heading, intro, body, button and footer", () => {
    const html = emailLayout({
      heading: "Hello",
      intro: "Hi there",
      body: "<p>Body</p>",
      cta: { label: "Go", href: "https://x.test" },
      footer: adminFooter(),
    });
    expect(html).toContain("<h2");
    expect(html).toContain("Hi there");
    expect(html).toContain("<p>Body</p>");
    expect(html).toContain('href="https://x.test"');
    expect(html).toContain("max-width: 480px");
  });
  it("leaves out the button and intro when not given", () => {
    const html = emailLayout({ heading: "H", body: "", footer: "", width: 520 });
    expect(html).not.toContain("<a");
    expect(html).toContain("max-width: 520px");
  });
});
