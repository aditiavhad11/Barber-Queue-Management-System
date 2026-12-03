import test from "node:test";
import assert from "node:assert/strict";
import { closureTemplate, escapeHtml, adminMessageTemplate } from "../src/services/mailTemplates.js";
import { draftComplaintEmail, parseDraft, templateDraft, buildMessages } from "../src/services/groqService.js";

test("templates escape user text in the HTML part", () => {
  const mail = adminMessageTemplate({ recipientName: "<b>Sam</b>", subject: "Hi", body: "<script>x</script>\nline2" });
  assert.doesNotMatch(mail.html, /<script>/);
  assert.match(mail.html, /&lt;script&gt;/);
  assert.match(mail.html, /<br>/);
  assert.equal(escapeHtml(`a&"'`), "a&amp;&quot;&#39;");
});

test("closure email explains wait / refund for every closure kind", () => {
  for (const kind of ["emergency", "annual", "suspension"]) {
    const mail = closureTemplate({ kind, customerName: "Asha", shopName: "Cut & Co", token: "A004", reason: "Diwali", queueUrl: "http://x/app/queue?closure=1" });
    assert.match(mail.text, /wait for the shop to reopen/i);
    assert.match(mail.text, /phone number/i);
    assert.match(mail.subject, /Cut & Co/);
  }
});

test("groq draft: parses fenced JSON and rejects unusable replies", () => {
  assert.deepEqual(parseDraft('```json\n{"subject":"S","body":"B body"}\n```'), { subject: "S", body: "B body" });
  assert.throws(() => parseDraft("nonsense"), /could not be understood/);
});

test("groq draft: falls back to a template without an API key", async () => {
  const draft = await draftComplaintEmail(
    { shopName: "Cut & Co", ownerName: "Ravi", issueType: "Service", subject: "Rude", description: "Staff was rude" },
    { apiKey: "" },
  );
  assert.equal(draft.aiGenerated, false);
  assert.match(draft.body, /Staff was rude/);
});

test("groq draft: calls Groq with the complaint and never sends customer contact data", async () => {
  let sent;
  const fetchImpl = async (url, options) => {
    sent = { url, options };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"subject":"Complaint","body":"Please look into it.\\n\\nRegards,"}' } }] }) };
  };
  const draft = await draftComplaintEmail(
    { shopName: "Cut & Co", ownerName: "Ravi", issueType: "Queue", subject: "Long wait", description: "Waited 2 hours", customerEmail: "secret@x.com" },
    { apiKey: "gsk_test", fetchImpl },
  );
  assert.equal(draft.aiGenerated, true);
  assert.match(sent.url, /api\.groq\.com/);
  assert.match(sent.options.headers.Authorization, /Bearer gsk_test/);
  assert.doesNotMatch(sent.options.body, /secret@x\.com/);
  assert.equal(buildMessages({ shopName: "A", description: "d" })[0].role, "system");
  assert.ok(templateDraft({ shopName: "A" }).subject);
});

test("groq draft: surfaces upstream errors", async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}) });
  await assert.rejects(draftComplaintEmail({ shopName: "A" }, { apiKey: "gsk_x", fetchImpl }), /API key was rejected/);
});
