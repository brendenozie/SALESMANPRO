/**
 * tests/blog-content-certification.test.ts
 *
 * The Blog & Content lifecycle through the real API routes and a real database: two companies,
 * and an owner, editor-in-chief, author, writer, moderator, cashier and visitor.
 * Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/blog_test?replicaSet=rs0" npm run test:blog
 *
 * Pass a name pattern to run one group, e.g. "^[A-C]", so groups can run side by side on separate databases.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";
process.env.CRON_SECRET = "";

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import * as nextAuth from "next-auth/next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// Outside a running Next.js server these two have no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import prisma from "../server/db/prismadb";
import { peekJsonBody } from "../lib/api/parseBody";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { executeScheduledPublications } from "../lib/blog/lifecycle";
import { queryPublicBlogs, listPublicCategories } from "../lib/blog/contentService";
import { processTelemetryBatch } from "../lib/analytics/aggregationService";
import { getBlogDashboardData } from "../lib/multi-vertical-dashboard-service";
import { pageDataInclude } from "../lib/company-fetcher";
import { evaluateRouteAccess } from "../lib/route-access/evaluator";
import { canAccessRoute, resolveAuthorizationContext } from "../lib/rbac";
import { ThemeSectionContainer } from "../lib/website-builder/createThemeSectionAdapter";
import { CONTENT_TEMPLATES } from "../lib/website-builder/registry/content";
import * as postBlogApi from "../app/api/admin/post-blog/route";
import * as allBlogsApi from "../app/api/admin/get-all-blogs/route";
import * as blogsApi from "../app/api/admin/[slug]/blogs/route";
import * as blogApi from "../app/api/admin/[slug]/blogs/[id]/route";
import * as moderationApi from "../app/api/admin/[slug]/blog-comments/route";
import * as categoriesApi from "../app/api/admin/[slug]/blog-categories/route";
import * as analyticsApi from "../app/api/admin/[slug]/blog-analytics/route";
import * as newsletterApi from "../app/api/admin/[slug]/newsletter/route";
import * as writersApi from "../app/api/admin/writers/route";
import * as writerApi from "../app/api/admin/writers/[id]/route";
import * as inquiriesApi from "../app/api/admin/inquiries/route";
import * as commentsApi from "../app/api/site/[slug]/blog/[id]/comments/route";
import * as engageApi from "../app/api/site/[slug]/blog/[id]/engage/route";
import * as subscribeApi from "../app/api/site/[slug]/newsletter/subscribe/route";
import * as unsubscribeApi from "../app/api/site/[slug]/newsletter/unsubscribe/route";
import * as myBlogApi from "../app/api/site/[slug]/me/blog/route";
import * as publicFeedApi from "../app/api/site/blogs/route";
import * as rssApi from "../app/site/[slug]/blog/rss.xml/route";
import * as messageApi from "../app/api/conversations/send-to-admin/route";
import * as accessApi from "../app/api/content/access/route";
import * as checkoutApi from "../app/api/content/checkout/route";
import * as eventsApi from "../app/api/analytics/events/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
(EmailService as any).sendEmail = async (m: any) => (mail.push(m), { success: true, provider: "SMTP" });
globalThis.fetch = (async () => {
  throw new Error("network blocked in tests");
}) as any;
/** The reader signed in to the public site, if any. */
let reader: any = null;
(nextAuth as any).getServerSession = async () => (reader ? { user: reader } : null);

const id = () => randomBytes(12).toString("hex");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, probe: () => Promise<T | null | undefined | false> | T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const v = await probe();
    if (v) return v;
    await wait(50);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function person(role: string, companyId: string | null, name = role) {
  const user = id();
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name, email: `${user}@example.com`, role, isActive: true, authVersion: 1, ...(companyId ? { companyId: { $oid: companyId } } : {}) }],
  });
  const token = await encode({ token: { id: user, sub: user, name, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, name, role };
}

async function staff(companyId: string, name: string, permissions: string[] | null, accessScope = "COMPANY", role = "STAFF") {
  const p = await person(role, companyId, name);
  const r = permissions && (await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any }));
  await prisma.staffProfile.create({
    data: { userId: p.user, companyId, jobTitle: name, department: "Content", ...(r ? { roleId: r.id } : {}), accessScope } as any,
  });
  return p;
}

async function makeStore(name = "Savanna Journal") {
  const store = id();
  const owner = await person("ADMIN", store, "Owner");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: store }, name, slug: `s${store}`, category: "Blog & Content", contactEmail: "s@example.com", userId: { $oid: owner.user } }],
  });
  return {
    store,
    slug: `s${store}`,
    owner,
    // The permissions lib/rbac/verticalRoleRegistry.ts gives these two blog roles
    chief: await staff(store, "Chief", ["dashboard.view", "cms.view", "cms.publish", "marketing.view"]),
    author: await staff(store, "Author", ["dashboard.view", "cms.view"], "OWN_RECORDS"),
    writer: await staff(store, "Writer", null, "COMPANY", "WRITER"),
    moderator: await staff(store, "Moderator", null, "COMPANY", "MODERATOR"),
    cashier: await staff(store, "Cashier", ["dashboard.view", "pos.access"]),
  };
}
type Store = Awaited<ReturnType<typeof makeStore>>;

/** The real address of each route: the route access engine decides by path. */
const ADDRESSES: Array<[any, string]> = [
  [postBlogApi, "/api/admin/post-blog"],
  [allBlogsApi, "/api/admin/get-all-blogs"],
  [blogsApi, "/api/admin/[slug]/blogs"],
  [blogApi, "/api/admin/[slug]/blogs/[id]"],
  [moderationApi, "/api/admin/[slug]/blog-comments"],
  [categoriesApi, "/api/admin/[slug]/blog-categories"],
  [analyticsApi, "/api/admin/[slug]/blog-analytics"],
  [newsletterApi, "/api/admin/[slug]/newsletter"],
  [writersApi, "/api/admin/writers"],
  [writerApi, "/api/admin/writers/[id]"],
  [inquiriesApi, "/api/admin/inquiries"],
];
function addressOf(handler: any, params: Record<string, string> = {}): string {
  const found = ADDRESSES.find(([api]) => Object.values(api).includes(handler));
  return (found?.[1] || "/api/test").replace(/\[(\w+)\]/g, (_, key) => params[key]);
}

async function call(handler: any, method: string, opts: { token?: string; body?: any; query?: Record<string, string>; headers?: any; params?: any; ip?: string } = {}) {
  const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
  const req = new NextRequest(`http://localhost${addressOf(handler, opts.params)}${qs}`, {
    method,
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    headers: { "Content-Type": "application/json", "x-forwarded-for": opts.ip || id(), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...(opts.headers || {}) },
  });
  const res = await handler(req as any, { params: Promise.resolve(opts.params || {}) } as any);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text };
}

const BODY = "<h2>Why it matters</h2><p>Enough words to be a real article about growing coffee at home.</p>";
const save = (s: Store, who: { token: string }, body: any) =>
  call(body.id ? postBlogApi.PUT : postBlogApi.POST, body.id ? "PUT" : "POST", {
    token: who.token,
    body: { companyId: s.store, title: "Growing coffee", content: BODY, author: "Amina W", categories: ["Coffee"], tags: ["beans"], ...body },
  });
async function article(s: Store, who: { token: string }, body: any = {}) {
  const r = await save(s, who, body);
  assert.ok(r.status === 201 || r.status === 200, JSON.stringify(r.json));
  return r.json.data.blog;
}
const patch = (s: Store, who: { token: string }, blogId: string, body: any) =>
  call(blogApi.PATCH, "PATCH", { token: who.token, params: { slug: s.slug, id: blogId }, body });
const move = (s: Store, who: { token: string }, blogId: string, targetStatus: string, extra: any = {}) =>
  patch(s, who, blogId, { action: "transition", targetStatus, ...extra });
const stored = (blogId: string) => prisma.blog.findUniqueOrThrow({ where: { id: blogId }, include: { seo: true, revisions: true, auditLogs: true } });
const list = (s: Store, who: { token: string }, query: any = {}) => call(blogsApi.GET, "GET", { token: who.token, params: { slug: s.slug }, query });
const publicList = async (s: Store, q: any = {}) => (await queryPublicBlogs({ companyId: s.store, ...q })).blogs.map((b) => b.title);
const comment = (s: Store, blogId: string, body: any = {}, opts: any = {}) =>
  call(commentsApi.POST, "POST", { params: { slug: s.slug, id: blogId }, body: { content: "Lovely read", authorName: "Joy", ...body }, ...opts });
const readComments = async (s: Store, blogId: string) =>
  (await call(commentsApi.GET, "GET", { params: { slug: s.slug, id: blogId } })).json.comments.map((c: any) => c.content);
const moderate = (s: Store, who: { token: string }, body: any, method: "PATCH" | "POST" = "PATCH") =>
  call(moderationApi[method], method, { token: who.token, params: { slug: s.slug }, body });

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  if (only && !only.test(name)) return;
  notices.length = mail.length = 0;
  reader = null;
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (e: any) {
    failed++;
    console.log(`[FAIL] ${name}: ${String(e?.stack || e).split("\n").filter((l) => !/node_modules|node:/.test(l)).slice(0, 8).join(" | ").slice(0, 900)}`);
  }
}

async function run() {
  // Creating a collection inside a transaction is slow enough on an empty database to time out.
  for (const create of ["Blog", "SeoBlog", "BlogRevision", "BlogAuditLog", "BlogEditorialComment"]) {
    await prisma.$runCommandRaw({ create }).catch(() => null);
  }

  // ---------------------------------------------------------------- A. Publish, update, unpublish
  await check("A1 a published article reaches the list, its topic, search, the feed, RSS and the home page data", async () => {
    const s = await makeStore();
    const blog = await article(s, s.owner, { status: "PUBLISHED", seo: { title: "Coffee at home", description: "How to" } });
    const row = await stored(blog.id);
    assert.deepEqual([row.companyId, row.status, row.published, row.authorName, row.seo?.title], [s.store, "PUBLISHED", true, "Amina W", "Coffee at home"]);
    assert.ok(row.publishedAt);
    assert.deepEqual(await publicList(s), ["Growing coffee"]);
    for (const q of [{ category: "Coffee" }, { category: "coffee" }, { tag: "beans" }, { search: "GROWING" }, { search: "home" }, { search: "beans" }, { author: "amina w" }]) {
      assert.deepEqual(await publicList(s, q), ["Growing coffee"], JSON.stringify(q));
    }
    await article(s, s.owner, { title: "Prices (2026)", status: "PUBLISHED", categories: ["News"], tags: [], author: "Dr. O'Neil" });
    assert.deepEqual(await publicList(s, { search: "(2026)" }), ["Prices (2026)"]);
    assert.deepEqual(await publicList(s, { author: "Dr. O'Neil" }), ["Prices (2026)"]);
    assert.equal((await list(s, s.owner, { search: "(2026)" })).json.blogs.length, 1);
    await prisma.blog.updateMany({ where: { companyId: s.store, title: "Prices (2026)" }, data: { status: "DRAFT" } });
    for (const q of [{ category: "Tea" }, { search: "tractor" }, { search: "((" }, { search: ".*" }, { author: "Nobody" }]) {
      assert.deepEqual(await publicList(s, q), [], JSON.stringify(q));
    }
    const feed = await call(publicFeedApi.GET, "GET", { query: { id: s.store } });
    assert.deepEqual([feed.json.data.length, feed.json.data[0].views, feed.json.data[0].content], [1, 0, undefined]);
    assert.match((await call(rssApi.GET, "GET", { params: { slug: s.slug } })).text, /Growing coffee/);
    const home = await prisma.company.findUniqueOrThrow({ where: { id: s.store }, include: pageDataInclude() as any }) as any;
    assert.deepEqual([home.blogs.length, home.blogs[0].content], [1, undefined]);
    assert.deepEqual((await listPublicCategories(s.store)).map((c) => [c.name, c.count]), [["Coffee", 1]]);
  });
  await check("A2 an update shows at once, and the old address redirects", async () => {
    const s = await makeStore();
    const blog = await article(s, s.owner, { status: "PUBLISHED", slug: "growing-coffee" });
    const first = await stored(blog.id);
    await article(s, s.owner, { id: blog.id, status: "PUBLISHED", title: "Growing better coffee", slug: "better-coffee" });
    const row = await stored(blog.id);
    assert.deepEqual([row.slug, row.redirectFrom, row.publishedAt?.getTime()], ["better-coffee", ["growing-coffee"], first.publishedAt?.getTime()]);
    assert.deepEqual(await publicList(s), ["Growing better coffee"]);
    assert.equal(row.revisions.length, 2);
  });
  await check("A3 drafts, private, expired, deleted and unpublished articles are nowhere public", async () => {
    const s = await makeStore();
    const live = await article(s, s.owner, { title: "Live", status: "PUBLISHED" });
    await article(s, s.owner, { title: "Draft" });
    await article(s, s.owner, { title: "Private", status: "PUBLISHED", visibility: "PRIVATE" });
    await article(s, s.owner, { title: "Expired", status: "PUBLISHED", expiresAt: new Date(Date.now() - 1000).toISOString() });
    const gone = await article(s, s.owner, { title: "Gone", status: "PUBLISHED" });
    await call(blogApi.DELETE, "DELETE", { token: s.owner.token, params: { slug: s.slug, id: gone.id } });
    assert.deepEqual(await publicList(s), ["Live"]);
    assert.equal((await move(s, s.owner, live.id, "DRAFT")).status, 200);
    assert.deepEqual(await publicList(s), []);
    assert.equal((await call(publicFeedApi.GET, "GET", { query: { id: s.store } })).json.data.length, 0);
    assert.doesNotMatch((await call(rssApi.GET, "GET", { params: { slug: s.slug } })).text, /<item>/);
    assert.equal((await call(accessApi.GET, "GET", { query: { contentId: live.id } })).status, 404, "a draft cannot be read by id");
    assert.equal((await comment(s, live.id)).status, 404);
    assert.equal((await call(blogApi.GET, "GET", { token: s.owner.token, params: { slug: s.slug, id: live.id } })).json.blog.title, "Live", "staff keep access");
  });
  await check("A4 scheduled articles publish once at their time and tell the author", async () => {
    const s = await makeStore();
    const due = new Date(Date.now() - 60_000).toISOString();
    const blog = await article(s, s.owner, { status: "SCHEDULED", scheduledAt: due });
    const later = await article(s, s.owner, { title: "Later", status: "SCHEDULED", scheduledAt: new Date(Date.now() + 3_600_000).toISOString() });
    assert.equal((await save(s, s.owner, { status: "SCHEDULED" })).status, 400, "a schedule needs a time");
    assert.deepEqual(await publicList(s), []);
    const runs = await Promise.all([executeScheduledPublications(s.store), executeScheduledPublications(s.store)]);
    assert.equal(runs[0].publishedCount + runs[1].publishedCount, 1);
    assert.deepEqual([(await stored(blog.id)).status, (await stored(later.id)).status], ["PUBLISHED", "SCHEDULED"]);
    assert.ok(notices.some((n) => n.eventType === "BLOG_PUBLISHED" && n.recipientPolicy.userIds.includes(s.owner.user)));
  });
  await check("A5 autosave never changes a live article, and a saved title cannot carry a script", async () => {
    const s = await makeStore();
    const blog = await article(s, s.owner, { status: "PUBLISHED", content: `${BODY}<img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)">x</a>` });
    assert.doesNotMatch((await stored(blog.id)).content, /script|onerror|javascript/i);
    for (const title of ["Half", "Half finished"]) {
      const r = await patch(s, s.owner, blog.id, { action: "autosave", title, content: "<p>half</p>", expectedVersion: 1 });
      assert.deepEqual([r.status, r.json.heldAsCopy], [200, true]);
    }
    const row = await stored(blog.id);
    assert.equal(row.title, "Growing coffee");
    assert.deepEqual(row.revisions.filter((r) => r.isAutosave).map((r) => r.title), ["Half finished"], "one unsaved copy, the newest");
    const draft = await article(s, s.owner, { title: "Draft" });
    assert.equal((await patch(s, s.owner, draft.id, { action: "autosave", title: "Draft 2", expectedVersion: 1 })).status, 200);
    assert.equal((await stored(draft.id)).title, "Draft 2");
    assert.equal((await patch(s, s.owner, draft.id, { action: "autosave", title: "Old", expectedVersion: 1 })).status, 409, "a stale editor is told");
  });

  // ---------------------------------------------------------------- B. Staff workflow
  await check("B1 author submits, editor asks for changes, author resubmits, editor approves and publishes, each side is told", async () => {
    const s = await makeStore();
    const blog = await article(s, s.author, { status: "SUBMITTED" });
    assert.equal((await stored(blog.id)).authorId, s.author.user);
    const asked = await until("review notice", () => notices.find((n) => n.eventType === "BLOG_REVIEW_REQUESTED"));
    assert.ok(asked.recipientPolicy.type === "COMPANY_ADMINS" && asked.recipientPolicy.userIds.includes(s.chief.user), "the editor hears, not only the owner");
    assert.ok(!asked.recipientPolicy.userIds.includes(s.author.user) && !asked.recipientPolicy.userIds.includes(s.cashier.user));
    assert.match(asked.actionUrl, new RegExp(`/admin/${s.slug}/blogs\\?openBlogId=${blog.id}`));
    assert.deepEqual((await list(s, s.chief, { health: "pending-review" })).json.blogs.map((b: any) => b.id), [blog.id]);

    assert.equal((await move(s, s.chief, blog.id, "REVISION_REQUESTED")).status, 400, "a request for changes needs a note");
    assert.equal((await move(s, s.chief, blog.id, "REVISION_REQUESTED", { note: "Add a photo" })).status, 200);
    const told = await until("author notice", () => notices.find((n) => n.eventType === "BLOG_STATUS_CHANGED"));
    assert.deepEqual([told.recipientPolicy.userIds, told.message], [[s.author.user], "Add a photo"]);
    const seen = await call(blogApi.GET, "GET", { token: s.author.token, params: { slug: s.slug, id: blog.id } });
    assert.equal(seen.json.blog.editorialComments[0].content, "Add a photo");
    assert.deepEqual(seen.json.permissions.transitions.sort(), ["DRAFT", "SUBMITTED"]);

    await article(s, s.author, { id: blog.id, status: "SUBMITTED", content: `${BODY}<p>Photo added</p>` });
    assert.equal((await move(s, s.chief, blog.id, "APPROVED")).status, 200);
    assert.equal((await move(s, s.author, blog.id, "PUBLISHED")).status, 403);
    assert.equal((await move(s, s.chief, blog.id, "PUBLISHED")).status, 200);
    await until("live notice", () => notices.find((n) => n.eventType === "BLOG_STATUS_CHANGED" && /is live/.test(n.title) && n.recipientPolicy.userIds.includes(s.author.user)));
    assert.deepEqual(await publicList(s), ["Growing coffee"]);
    const trail = (await stored(blog.id)).auditLogs.map((l) => l.actorName);
    assert.ok(trail.includes("Author") && trail.includes("Chief"), "who did what is recorded");
  });
  await check("B2 people without publishing rights cannot go live by any route", async () => {
    const s = await makeStore();
    for (const who of [s.author, s.writer]) {
      for (const status of ["PUBLISHED", "SCHEDULED", "APPROVED"]) {
        const r = await save(s, who, { title: `${who.name} ${status}`, status, scheduledAt: new Date(0).toISOString() });
        assert.deepEqual([r.status, r.json.data.status], [201, "SUBMITTED"], `${who.name} ${status}`);
      }
      assert.equal((await save(s, who, { status: "ARCHIVED" })).status, 403);
      const viaList = await call(blogsApi.POST, "POST", { token: who.token, params: { slug: s.slug }, body: { title: "Direct", content: BODY, status: "PUBLISHED" } });
      assert.equal(viaList.json.status, "SUBMITTED");
      assert.equal((await call(blogsApi.POST, "POST", { token: who.token, params: { slug: s.slug }, body: { action: "execute_scheduled" } })).status, 403);
    }
    assert.deepEqual(await publicList(s), []);
  });
  await check("B3 a live article cannot be changed, unpublished or deleted without publishing rights", async () => {
    const s = await makeStore();
    const blog = await article(s, s.author, { status: "SUBMITTED" });
    await move(s, s.owner, blog.id, "APPROVED");
    await move(s, s.owner, blog.id, "PUBLISHED");
    for (const to of ["DRAFT", "ARCHIVED", "UPDATED"]) assert.equal((await move(s, s.author, blog.id, to)).status, 403, to);
    assert.equal((await call(blogApi.DELETE, "DELETE", { token: s.author.token, params: { slug: s.slug, id: blog.id } })).status, 403);
    notices.length = 0;
    const r = await save(s, s.author, { id: blog.id, status: "PUBLISHED", title: "Changed", content: "<p>Changed text that nobody checked</p>" });
    assert.deepEqual([r.status, r.json.data.heldForReview], [200, true]);
    let row = await stored(blog.id);
    assert.deepEqual([row.title, row.status], ["Growing coffee", "PUBLISHED"]);
    const proposal = row.revisions.find((v) => v.changeSummary === "Proposed change")!;
    assert.equal(proposal.title, "Changed");
    await until("proposal notice", () => notices.find((n) => /Proposed change/.test(n.title)));
    assert.equal((await patch(s, s.author, blog.id, { action: "restore", revisionId: proposal.id })).status, 403, "nor through version history");
    assert.equal((await patch(s, s.chief, blog.id, { action: "restore", revisionId: proposal.id })).status, 200);
    row = await stored(blog.id);
    assert.deepEqual([row.title, row.status], ["Changed", "PUBLISHED"]);
  });
  await check("B4 authors see their own and assigned work; a cashier sees and does nothing", async () => {
    const s = await makeStore();
    const mine = await article(s, s.author, { title: "Mine" });
    const theirs = await article(s, s.owner, { title: "Owner draft" });
    const titles = async (who: any) => (await list(s, who)).json.blogs.map((b: any) => b.title).sort();
    assert.deepEqual(await titles(s.author), ["Mine"]);
    assert.deepEqual(await titles(s.chief), ["Mine", "Owner draft"]);
    assert.equal((await save(s, s.author, { id: theirs.id, title: "Hijack" })).status, 403);
    assert.equal((await patch(s, s.author, theirs.id, { action: "autosave", title: "Hijack" })).status, 404);
    assert.equal((await move(s, s.writer, mine.id, "SUBMITTED")).status, 404, "a draft of someone else");
    // The create route once updated whatever id it was given
    const viaCreate = await call(blogsApi.POST, "POST", { token: s.author.token, params: { slug: s.slug }, body: { id: theirs.id, title: "Hijack", content: BODY } });
    assert.equal(viaCreate.status, 201);
    assert.equal((await stored(theirs.id)).title, "Owner draft");

    assert.equal((await patch(s, s.author, theirs.id, { action: "assign", assignedToId: s.author.user })).status, 404);
    assert.equal((await patch(s, s.chief, theirs.id, { action: "assign", assignedToId: s.author.user })).status, 200);
    await until("assignment notice", () => notices.find((n) => /You were assigned/.test(n.title) && n.recipientPolicy.userIds[0] === s.author.user));
    assert.ok((await titles(s.author)).includes("Owner draft"));
    assert.equal((await save(s, s.author, { id: theirs.id, title: "Now edited" })).status, 200);

    for (const r of [
      await list(s, s.cashier),
      await save(s, s.cashier, {}),
      await call(allBlogsApi.GET, "GET", { token: s.cashier.token, query: { companyId: s.store } }),
      await call(analyticsApi.GET, "GET", { token: s.cashier.token, params: { slug: s.slug } }),
      await call(newsletterApi.GET, "GET", { token: s.cashier.token, params: { slug: s.slug } }),
      await call(categoriesApi.GET, "GET", { token: s.cashier.token, params: { slug: s.slug } }),
    ]) assert.equal(r.status, 403, JSON.stringify(r.json));
  });
  await check("B5 moderators can open the Blogs page and moderate, but not write or send newsletters", async () => {
    const s = await makeStore();
    const ctx = await resolveAuthorizationContext({ id: s.moderator.user }, s.store);
    assert.equal(canAccessRoute(ctx, `/admin/${s.slug}/blogs`).allowed, true);
    assert.equal((await call(moderationApi.GET, "GET", { token: s.moderator.token, params: { slug: s.slug } })).status, 200);
    assert.equal((await save(s, s.moderator, {})).status, 403);
    assert.equal((await call(newsletterApi.GET, "GET", { token: s.moderator.token, params: { slug: s.slug } })).status, 403);
  });

  await check("B6 staff reach only the admin APIs their role opens", async () => {
    const s = await makeStore();
    const support = await staff(s.store, "Support", ["dashboard.view", "customers.view"]);
    await call(inquiriesApi.POST, "POST", { body: { companyId: s.store, clientName: "Otieno", clientEmail: "o@example.com", message: "Hello" } });
    const read = (who: any) => call(inquiriesApi.GET, "GET", { token: who.token, query: { companyId: s.store } });
    assert.equal((await read(support)).json.data.results.length, 1);
    for (const who of [s.author, s.cashier]) assert.equal((await read(who)).status, 403);
    assert.equal((await list(s, support)).status, 403);
    const ctx = await resolveAuthorizationContext({ id: s.chief.user }, s.store);
    const ask = (pathname: string, httpMethod = "GET") =>
      evaluateRouteAccess({ pathname, httpMethod, user: { id: s.chief.user, role: "STAFF", companyId: s.store, permissions: ctx.permissions } as any, authoritativeCompanyId: s.store } as any);
    assert.equal((await ask(`/api/admin/${s.slug}/blogs`)).allowed, true);
    for (const path of ["/api/admin/payroll", "/api/admin/orders"]) assert.equal((await ask(path)).allowed, false, path);
    for (const method of ["PUT", "DELETE"]) assert.equal((await ask(`/api/admin/settings/users/${s.author.user}`, method)).allowed, false, method);
  });

  await check("B7 a save is not lost when memory is cleaned up between the access check and the handler", async () => {
    setFlagsFromString("--expose_gc");
    const gc = runInNewContext("gc") as () => void;
    for (let i = 0; i < 20; i++) {
      const req = new NextRequest("http://localhost/api/test", { method: "POST", body: JSON.stringify({ title: "Kept" }) });
      assert.equal((await peekJsonBody(req)).title, "Kept");
      await new Promise((r) => setTimeout(r, 5));
      gc();
      await new Promise((r) => setTimeout(r, 5));
      assert.equal((await req.json()).title, "Kept");
    }
  });

  // ---------------------------------------------------------------- C. Two companies
  await check("C1 no one reads or changes another company's articles, comments, categories or writers", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    const blog = await article(b, b.owner, { title: "Beta secret" });
    const live = await article(b, b.owner, { title: "Beta live", status: "PUBLISHED" });
    const said = (await comment(b, live.id)) && (await prisma.comment.findFirstOrThrow({ where: { blogId: live.id } }));
    for (const who of [a.owner, a.chief, a.author]) {
      for (const slug of [a.slug, b.slug]) {
        const t = { token: who.token, params: { slug, id: blog.id } };
        assert.ok([403, 404].includes((await call(blogApi.GET, "GET", t)).status));
        assert.ok([403, 404].includes((await call(blogApi.PATCH, "PATCH", { ...t, body: { action: "transition", targetStatus: "PUBLISHED" } })).status));
        assert.ok([403, 404].includes((await call(blogApi.DELETE, "DELETE", t)).status));
      }
      assert.equal((await list(b, who)).status, 403);
      assert.equal((await save(b, who, { title: "Planted" })).status, 403);
      assert.equal((await save(a, who, { id: blog.id, title: "Stolen" })).status, 404);
      assert.equal((await call(allBlogsApi.GET, "GET", { token: who.token, query: { companyId: b.store } })).status, 403);
    }
    assert.equal((await moderate(a, a.owner, { commentId: said.id, status: "HIDDEN" })).status, 404);
    assert.equal((await moderate(a, a.owner, { action: "reply", commentId: said.id, content: "hi" }, "POST")).status, 404);
    assert.deepEqual((await list(a, a.owner)).json.blogs, []);
    assert.deepEqual(await publicList(a), []);
    assert.equal((await comment(a, live.id)).status, 404, "an article only answers on its own store");
    assert.equal((await call(engageApi.POST, "POST", { params: { slug: a.slug, id: live.id }, body: { action: "react", visitorId: "visitor-1" } })).status, 404);
    assert.equal((await patch(a, a.owner, (await article(a, a.owner)).id, { action: "assign", assignedToId: b.author.user })).status, 400);
    assert.deepEqual([(await stored(blog.id)).title, (await stored(blog.id)).status], ["Beta secret", "DRAFT"]);
  });
  await check("C2 'my articles' returns the reader's own articles in this store only", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    await article(a, a.author, { title: "Mine" });
    await article(a, a.owner, { title: "Owner's draft" });
    await article(b, b.owner, { title: "Beta secret" });
    const get = (s: Store) => call(myBlogApi.GET, "GET", { params: { slug: s.slug } });
    assert.equal((await get(a)).status, 401);
    reader = { id: a.author.user };
    assert.deepEqual((await get(a)).json.items.map((i: any) => i.title), ["Mine"]);
    assert.deepEqual((await get(b)).json.items, []);
  });
  await check("C3 writers: scoped to the company, no password hash, no role escalation, and the login works", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    const add = (s: Store, who: any, body: any = {}) =>
      call(writersApi.POST, "POST", { token: who.token, body: { companyId: s.store, name: "Zuri", email: `${id()}@example.com`, password: "a-long-password", ...body } });
    assert.equal((await add(a, a.author)).status, 403);
    assert.equal((await add(a, a.owner, { role: "SUPER_ADMIN" })).status, 400);
    assert.equal((await add(a, a.owner, { password: "" })).status, 400);
    assert.equal((await add(b, a.owner)).status, 403);
    const made = await add(a, a.owner);
    assert.equal(made.status, 201, JSON.stringify(made.json));
    assert.doesNotMatch(made.text, /"password"|\$2[aby]\$/);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: made.json.data.userId } });
    assert.deepEqual([user.role, user.companyId], ["WRITER", a.store]);
    assert.ok(await (await import("bcryptjs")).default.compare("a-long-password", user.password!));

    const theirs = await call(writersApi.GET, "GET", { token: b.owner.token });
    assert.deepEqual(theirs.json.data, [], "without a companyId it once listed every company's writers");
    const params = { id: made.json.data.id };
    for (const [h, m] of [[writerApi.GET, "GET"], [writerApi.PUT, "PUT"], [writerApi.DELETE, "DELETE"]] as any) {
      assert.equal((await call(h, m, { token: b.owner.token, params, ...(m === "PUT" ? { body: { name: "Taken" } } : {}) })).status, 404, m);
    }
    assert.equal((await call(writerApi.PUT, "PUT", { token: a.owner.token, params, body: { role: "ADMIN" } })).status, 400);
    assert.equal((await add(b, b.owner, { email: user.email })).status, 409, "another company cannot claim the account");
    await prisma.blog.create({ data: { companyId: a.store, authorId: user.id, title: "T", slug: id(), content: "x", status: "PUBLISHED", publishedAt: new Date() } });
    const figures = (await call(writersApi.GET, "GET", { token: a.owner.token })).json.data[0];
    assert.deepEqual([figures.totalArticles, figures.articlesThisMonth], [1, 1]);
  });

  // ---------------------------------------------------------------- D. Readers talk back
  await check("D1 a guest's comment waits, reaches the moderator, and shows once approved", async () => {
    const s = await makeStore();
    const blog = await article(s, s.author, { status: "SUBMITTED" });
    await prisma.blog.update({ where: { id: blog.id }, data: { status: "PUBLISHED" } });
    const r = await comment(s, blog.id, { content: "<b>Lovely</b> read", authorEmail: "joy@example.com" });
    assert.deepEqual([r.status, r.json.status, r.json.comment], [201, "PENDING", null]);
    assert.match(r.json.message, /approved/);
    const notice = await until("moderation notice", () => notices.find((n) => n.eventType === "BLOG_COMMENT_CREATED"));
    assert.ok(/waiting for approval/.test(notice.title) && notice.recipientPolicy.userIds.includes(s.author.user));
    assert.deepEqual(await readComments(s, blog.id), []);
    const queue = (await call(moderationApi.GET, "GET", { token: s.moderator.token, params: { slug: s.slug }, query: { status: "PENDING" } })).json;
    assert.deepEqual([queue.pending, queue.comments[0].content], [1, "Lovely read"]);
    assert.equal((await moderate(s, s.author, { commentId: queue.comments[0].id, status: "APPROVED" })).status, 403);
    assert.equal((await moderate(s, s.moderator, { commentId: queue.comments[0].id, status: "APPROVED" })).status, 200);
    const shown = await call(commentsApi.GET, "GET", { params: { slug: s.slug, id: blog.id } });
    assert.deepEqual(shown.json.comments.map((c: any) => [c.authorName, c.content]), [["Joy", "Lovely read"]]);
    assert.doesNotMatch(shown.text, /joy@example/);

    assert.equal((await moderate(s, s.moderator, { action: "reply", commentId: queue.comments[0].id, content: "Thank you Joy" }, "POST")).status, 201);
    assert.deepEqual(await readComments(s, blog.id), ["Lovely read", "Thank you Joy"]);
    const sent = await until("reply email", () => mail.find((m) => m.recipient === "joy@example.com"));
    assert.match(sent.data.htmlContent, new RegExp(`https://${s.slug}\\.salesmanpro\\.store/blog/listings/`));
    for (const status of ["HIDDEN", "SPAM", "DELETED"]) {
      await moderate(s, s.moderator, { commentId: queue.comments[0].id, status });
      assert.ok(!(await readComments(s, blog.id)).includes("Lovely read"), status);
    }
  });
  await check("D2 the store chooses which comments wait; spam and bad input are stopped", async () => {
    const s = await makeStore();
    const blog = await article(s, s.owner, { status: "PUBLISHED" });
    reader = { id: (await person("USER", null, "Baraka")).user, name: "Baraka" };
    assert.equal((await comment(s, blog.id)).json.status, "APPROVED", "signed-in readers post at once by default");
    await moderate(s, s.owner, { action: "set_policy", policy: "ALL" }, "POST");
    assert.equal((await comment(s, blog.id)).json.status, "PENDING");
    reader = null;
    await moderate(s, s.owner, { action: "set_policy", policy: "NONE" }, "POST");
    assert.equal((await comment(s, blog.id)).json.status, "APPROVED");
    assert.equal((await comment(s, blog.id, { content: "http://a.co http://b.co http://c.co" })).json.status, "PENDING");
    const bot = await comment(s, blog.id, { content: "Buy pills", website: "http://pills" });
    assert.equal(bot.json.status, "PENDING", "a bot is not told");
    assert.equal((await prisma.comment.findFirstOrThrow({ where: { content: "Buy pills" } , orderBy: { createdAt: "desc" } })).status, "SPAM");
    for (const body of [{ content: "" }, { content: "<p></p>" }, { content: "x".repeat(2001) }, { authorEmail: "nope" }, { parentId: "zz" }, { parentId: id() }]) {
      assert.equal((await comment(s, blog.id, body)).status, 400, JSON.stringify(body).slice(0, 60));
    }
    const ip = id();
    const burst = [];
    for (let i = 0; i < 7; i++) burst.push((await comment(s, blog.id, {}, { ip })).status);
    assert.ok(burst.includes(429), burst.join());
  });
  await check("D3 replies stay on their own article, and one person cannot hide a comment by reporting it", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    for (const s of [a, b]) await moderate(s, s.owner, { action: "set_policy", policy: "NONE" }, "POST");
    const [pa, pb] = [await article(a, a.owner, { status: "PUBLISHED" }), await article(b, b.owner, { status: "PUBLISHED" })];
    const parent = (await comment(b, pb.id, { authorEmail: "victim@example.com" })).json.comment;
    assert.equal((await comment(a, pa.id, { parentId: parent.id, content: "Phishing" })).status, 400);
    await wait(100);
    assert.equal(mail.length, 0, "nobody on the other store is emailed");
    const report = (visitorId: string, ip: string) =>
      call(commentsApi.PATCH, "PATCH", { params: { slug: b.slug, id: pb.id }, ip, body: { commentId: parent.id, visitorId } });
    for (let i = 0; i < 4; i++) await report(`fake-${i}`, "10.0.0.1");
    assert.equal((await prisma.comment.findUniqueOrThrow({ where: { id: parent.id } })).status, "APPROVED");
    await report("x", "10.0.0.2");
    await report("x", "10.0.0.3");
    assert.equal((await prisma.comment.findUniqueOrThrow({ where: { id: parent.id } })).status, "PENDING", "three different people send it back to a moderator");
    await moderate(b, b.owner, { commentId: parent.id, status: "APPROVED" });
    await report("x", "10.0.0.4");
    assert.equal((await prisma.comment.findUniqueOrThrow({ where: { id: parent.id } })).status, "APPROVED", "the moderator's decision stands");
  });
  await check("D4 likes and bookmarks toggle and persist; poll votes stay in their own article", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    const [pa, pb] = [await article(a, a.owner, { status: "PUBLISHED" }), await article(b, b.owner, { status: "PUBLISHED" })];
    const engage = (s: Store, blogId: string, body: any) => call(engageApi.POST, "POST", { params: { slug: s.slug, id: blogId }, body: { visitorId: "visitor-1", ...body } });
    assert.deepEqual((({ active, reactionsCount }) => [active, reactionsCount])((await engage(a, pa.id, { action: "react" })).json), [true, 1]);
    assert.equal((await engage(a, pa.id, { action: "react", visitorId: "visitor-2" })).json.reactionsCount, 2);
    assert.equal((await engage(a, pa.id, { action: "react" })).json.reactionsCount, 1);
    assert.equal((await engage(a, pa.id, { action: "bookmark" })).json.active, true);
    assert.equal((await engage(a, pa.id, { action: "react", type: "EVIL" })).status, 400);
    assert.equal((await engage(a, pa.id, { action: "react", visitorId: "" })).status, 400);
    const poll = await prisma.blogPoll.create({ data: { blogId: pb.id, companyId: b.store, question: "?", options: [{ id: "y", label: "Yes" }] } });
    assert.equal((await engage(a, pa.id, { action: "vote", pollId: poll.id, optionId: "y" })).status, 404);
    assert.equal((await engage(b, pb.id, { action: "vote", pollId: poll.id, optionId: "n" })).status, 400);
    assert.equal((await engage(b, pb.id, { action: "vote", pollId: poll.id, optionId: "y" })).json.totalVotes, 1);
    assert.deepEqual((await list(a, a.owner, { sort: "likes" })).json.blogs.map((x: any) => x.likes), [1]);
  });
  await check("D5 an enquiry is stored for the right store and its people are told", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    const form = { companyId: a.store, clientName: "Otieno", clientEmail: "otieno@example.com", message: "Can you write for us?", propertyName: "Request a quote", status: "Archived" };
    const r = await call(inquiriesApi.POST, "POST", { body: form });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const notice = await until("enquiry notice", () => notices.find((n) => /New enquiry/.test(n.title)));
    assert.deepEqual([notice.companyId, notice.recipientPolicy.type, notice.actionUrl], [a.store, "COMPANY_ADMINS", `/admin/${a.slug}/inquiries`]);
    const inbox = async (s: Store, companyId = s.store) => call(inquiriesApi.GET, "GET", { token: s.owner.token, query: { companyId } });
    const mine = await inbox(a);
    assert.deepEqual(mine.json.data.results.map((i: any) => [i.clientName, i.status]), [["Otieno", "New"]]);
    assert.deepEqual(Object.keys(mine.json.data.results[0].company).sort(), ["id", "logoUrl", "name", "slug"]);
    assert.deepEqual((await inbox(b)).json.data.results, []);
    assert.equal((await inbox(b, a.store)).status, 403);
    for (const bad of [{ clientEmail: "nope" }, { message: "" }, { companyId: id() }]) {
      assert.ok([400, 404].includes((await call(inquiriesApi.POST, "POST", { body: { ...form, ...bad } })).status));
    }
    assert.equal((await getBlogDashboardData(a.store)).audience.newEnquiries, 1);
  });
  await check("D6 a theme's contact form reaches that store's owner, never another tenant's admin", async () => {
    const [, b] = [await makeStore("First store in the database"), await makeStore("Beta")];
    const r = await call(messageApi.POST, "POST", { body: { companyId: b.store, content: "NEW INQUIRY\n\nName: Joy\nEmail: joy-form@example.com\n\nMessage:\nHello" } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const talk = await prisma.conversation.findFirstOrThrow({ where: { companyId: b.store }, include: { participants: true } });
    assert.ok(talk.participants.some((p) => p.userId === b.owner.user));
    assert.equal(talk.participants.length, 2);
    const others = await prisma.user.findMany({ where: { id: { in: talk.participants.map((p) => p.userId) }, role: "ADMIN" } });
    assert.deepEqual(others.map((u) => u.id), [b.owner.user]);
    assert.equal((await call(messageApi.POST, "POST", { body: { companyId: b.store, content: "No address" } })).status, 400);
    assert.equal((await call(messageApi.POST, "POST", { body: { companyId: id(), content: "Email: a@b.com" } })).status, 404);
  });
  await check("D7 newsletter: one record per address, a working unsubscribe link in every email", async () => {
    const [a, b] = [await makeStore("Alpha"), await makeStore("Beta")];
    const sub = (s: Store, email: string) => call(subscribeApi.POST, "POST", { params: { slug: s.slug }, body: { email } });
    const send = (s: Store) => call(newsletterApi.POST, "POST", { token: s.owner.token, params: { slug: s.slug }, body: { subject: "Hello", htmlContent: "<p>News</p>" } });
    assert.equal((await send(a)).status, 400, "nobody to send to");
    for (const bad of ["", "nope", "a@b"]) assert.equal((await sub(a, bad)).status, 400, bad);
    assert.equal((await sub(a, "Joy@Example.com")).status, 201);
    assert.equal((await sub(a, "joy@example.com ")).status, 201);
    await sub(b, "other@example.com");
    assert.deepEqual((await prisma.newsletterSubscriber.findMany({ where: { companyId: a.store } })).map((x) => [x.email, x.status, x.consentRecordedAt !== null]), [["joy@example.com", "ACTIVE", true]]);
    assert.deepEqual((({ status, deliveredCount }) => [status, deliveredCount])((await send(a)).json.campaign), ["SENT", 1]);
    assert.deepEqual(mail.map((m) => m.recipient), ["joy@example.com"]);
    const link = new URL(mail[0].data.unsubscribeUrl);
    assert.equal(link.host, `${a.slug}.salesmanpro.store`);
    const click = (token: string) => call(unsubscribeApi.GET, "GET", { query: { token }, headers: { accept: "text/html" } });
    assert.match((await click("wrong")).text, /not valid/);
    assert.match((await click(link.searchParams.get("token")!)).text, /You have been unsubscribed/);
    assert.equal((await prisma.newsletterSubscriber.findFirstOrThrow({ where: { companyId: a.store } })).status, "UNSUBSCRIBED");
    assert.equal((await send(a)).status, 400);
    assert.doesNotMatch((await call(newsletterApi.GET, "GET", { token: a.owner.token, params: { slug: a.slug } })).text, /unsubscribeToken|other@example/);
  });

  // ---------------------------------------------------------------- E. After publication, and paid articles
  await check("E1 views, reads and likes reach the list, the analytics and the dashboard", async () => {
    const [s, other] = [await makeStore(), await makeStore("Other")];
    const quiet = await article(s, s.owner, { title: "Quiet", status: "PUBLISHED" });
    const loud = await article(s, s.owner, { title: "Loud", status: "PUBLISHED" });
    // The browser claims a different company. The article's own company is what counts.
    const ev = (eventType: string, blogId: string) => ({ eventType, blogId, companyId: other.store, channel: "STORE" }) as any;
    await processTelemetryBatch([ev("BLOG_VIEW", loud.id), ev("BLOG_VIEW", loud.id), ev("BLOG_READ", loud.id), ev("BLOG_VIEW", quiet.id), ev("BLOG_VIEW", id())]);
    assert.equal(await prisma.blogDailyMetric.count({ where: { companyId: other.store } }), 0);
    const rows = (await list(s, s.owner, { sort: "views" })).json;
    assert.deepEqual(rows.blogs.map((b: any) => [b.title, b.views]), [["Loud", 2], ["Quiet", 1]]);
    const stats = (await call(analyticsApi.GET, "GET", { token: s.owner.token, params: { slug: s.slug } })).json;
    assert.deepEqual([stats.summary.totalViews, stats.summary.totalReads, stats.topArticles[0].title], [3, 1, "Loud"]);
    const dash = await getBlogDashboardData(s.store);
    assert.deepEqual([dash.metrics.monthlyViews, dash.performance.topArticles.map((t: any) => [t.title, t.views])], [3, [["Loud", 2], ["Quiet", 1]]]);
    const forged = await call(eventsApi.POST, "POST", { body: { events: [{ eventType: "BLOG_PURCHASE", blogId: loud.id, metadata: { amount: 1e6 } }] } });
    assert.equal(forged.json.accepted, 0, "a browser cannot report a sale");
  });
  await check("E2 paid and members-only articles stay closed until they should open", async () => {
    const [s, thief] = [await makeStore(), await makeStore("Thief")];
    const paid = await article(s, s.owner, { status: "PUBLISHED", isPremium: true, price: 100 });
    const members = await article(s, s.owner, { title: "Members", status: "PUBLISHED", visibility: "MEMBERS_ONLY" });
    const open = (contentId: string) => call(accessApi.GET, "GET", { query: { contentId } });
    const buy = (body: any) => call(checkoutApi.POST, "POST", { body: { contentId: paid.id, companyId: s.store, phoneNumber: "0712345678", ...body } });
    for (const blog of [paid, members]) {
      const r = await open(blog.id);
      assert.deepEqual([r.json.hasAccess, r.json.content, r.json.requiresLogin], [false, undefined, true]);
    }
    assert.equal((await buy({})).status, 401, "paying without an account would buy nothing");
    const buyer = await person("USER", null, "Buyer");
    reader = { id: buyer.user, email: "buyer@example.com", role: "USER" };
    assert.match((await open(members.id)).json.content, /coffee/);
    assert.equal((await open(paid.id)).json.hasAccess, false);
    assert.equal((await buy({ companyId: thief.store })).status, 400, "the money cannot be sent to another store");
    assert.equal(await prisma.contentAccess.count({ where: { contentId: paid.id } }), 0);
    await prisma.contentAccess.create({ data: { companyId: s.store, userId: buyer.user, contentType: "BLOG", contentId: paid.id, amount: 100, paymentStatus: "COMPLETED" } });
    assert.match((await open(paid.id)).json.content, /coffee/);
    const stats = (await call(analyticsApi.GET, "GET", { token: s.owner.token, params: { slug: s.slug } })).json;
    assert.equal(stats.summary.paywallRevenue, 100);
  });
  await check("E3 renaming a category moves its articles; a hidden one leaves the public list", async () => {
    const s = await makeStore();
    const api = (m: "POST" | "PATCH", body: any, who = s.owner) => call(categoriesApi[m], m, { token: who.token, params: { slug: s.slug }, body });
    const cat = (await api("POST", { name: "Coffee" })).json.category;
    assert.equal((await api("POST", { name: "coffee" })).status, 409);
    await article(s, s.owner, { status: "PUBLISHED" });
    assert.equal((await api("PATCH", { id: cat.id, name: "Home Coffee" })).status, 200);
    assert.deepEqual(await publicList(s, { category: "home-coffee" }), ["Growing coffee"]);
    assert.deepEqual((await listPublicCategories(s.store)).map((c) => [c.name, c.count]), [["Home Coffee", 1]]);
    await api("PATCH", { id: cat.id, isVisible: false });
    assert.deepEqual(await listPublicCategories(s.store), []);
  });

  // ---------------------------------------------------------------- F. Home page and builder
  await check("F1 every builder section draws its own component once, in order, and can be hidden", async () => {
    const template = CONTENT_TEMPLATES["blog@v1"];
    const keys = ["hero", "latest-news", "featured-categories", "offerings", "popular-blogs", "staff-writers", "latest-podcast", "cta"];
    const sectionMap = Object.fromEntries(keys.map((k) => [k, createElement("i", null, `[${k}]`)]));
    const draw = (sections: any[]) =>
      (renderToStaticMarkup(createElement(ThemeSectionContainer, { sections, sectionMap })).match(/\[[a-z-]+\]/g) || []).map((x) => x.slice(1, -1));
    const seeded = template.authenticSections!.map((x) => ({ ...x, visible: true, content: { ...x.defaultContent } }));
    assert.deepEqual(draw(seeded), keys);
    assert.deepEqual(draw([...seeded].reverse()), [...keys].reverse());
    assert.deepEqual(draw(seeded.map((x) => ({ ...x, visible: x.id !== "blog-ctasection" }))), keys.slice(0, -1));
  });

  await wait(300); // let background sends finish
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => (console.error(e), process.exit(1)));
