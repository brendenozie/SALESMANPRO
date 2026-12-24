/**
 * tests/media-certification.test.ts
 *
 * The media business lifecycle through the real API routes and a real database: publishing, staff,
 * customers, paid items, memberships, tenant isolation and the website builder. Needs a disposable
 * local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/media_test?replicaSet=rs0" npm run test:media-business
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
// The platform's gateways, with made-up keys. The network is replaced below, so nothing leaves this machine.
Object.assign(process.env, {
  MPESA_ENVIRONMENT: "sandbox", MPESA_CONSUMER_KEY: "k", MPESA_CONSUMER_SECRET: "s", MPESA_SHORTCODE: "111111", MPESA_PASSKEY: "p",
  MPESA_BASE_URL: "https://mpesa.test", PAYSTACK_ENVIRONMENT: "test", PAYSTACK_SECRET_KEY: "sk_platform",
  MPESA_LIVE_CONSUMER_KEY: "", MPESA_LIVE_SHORTCODE: "", PAYSTACK_LIVE_SECRET_KEY: "", WHATSAPP_API_URL: "", SMS_API_KEY: "",
  AACCESS_KEY_ID: "test", ASECRET_ACCESS_KEY: "test", AS3_BUCKET_NAME: "mediabucket",
});

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import * as nextAuth from "next-auth/next";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// Outside a running Next.js server these two have no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };
(globalThis as any).React = React;

import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { EmailService } from "../lib/email/emailService";
import { processMpesaCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { getMediaItem, listPublicMedia } from "../lib/media/catalogue";
import { membershipOf } from "../lib/media/subscriptions";
import { pageDataInclude } from "../lib/company-fetcher";
import { getMediaDashboardData } from "../lib/multi-vertical-dashboard-service";
import { MEDIA_RULES } from "../lib/media/centralMediaService";
import { ThemeSectionContainer } from "../lib/website-builder/createThemeSectionAdapter";
import { CONTENT_TEMPLATES } from "../lib/website-builder/registry/content";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import MediaSite from "../components/site/layouts/MediaLayout/body/MediaSite";
import HeroSection from "../components/site/layouts/MediaLayout/body/components/HeroSection";
import * as videosApi from "../app/api/admin/videos/route";
import * as videoApi from "../app/api/admin/videos/[id]/route";
import * as videoAlbumsApi from "../app/api/admin/videos-albums/route";
import * as videoAlbumApi from "../app/api/admin/videos-albums/[id]/route";
import * as photoAlbumsApi from "../app/api/admin/photos-albums/route";
import * as photoAlbumApi from "../app/api/admin/photos-albums/[id]/route";
import * as photosApi from "../app/api/admin/photos/route";
import * as photoApi from "../app/api/admin/photos/[id]/route";
import * as contentsApi from "../app/api/admin/content/route";
import * as contentApi from "../app/api/admin/content/[id]/route";
import * as podcastsApi from "../app/api/admin/podcasts/route";
import * as podcastApi from "../app/api/admin/podcasts/[id]/route";
import * as scheduleApi from "../app/api/admin/schedule/route";
import * as picksApi from "../app/api/admin/media-featured-picks/route";
import * as plansApi from "../app/api/admin/media-subscriptions/route";
import * as refundApi from "../app/api/admin/media-subscriptions/refund/route";
import { POST as paystackWebhook } from "../app/api/webhooks/paystack/route";
import * as profileApi from "../app/api/admin/media-profile/route";
import * as rightsApi from "../app/api/admin/media/rights/route";
import * as analyticsApi from "../app/api/admin/media-analytics/route";
import * as sponsorsApi from "../app/api/admin/sponsors/route";
import * as inquiriesApi from "../app/api/admin/inquiries/route";
import * as accessApi from "../app/api/content/access/route";
import * as checkoutApi from "../app/api/content/checkout/route";
import * as streamApi from "../app/api/content/stream/route";
import * as publicApi from "../app/api/site/[slug]/media/route";
import * as subscribeApi from "../app/api/site/[slug]/media/subscriptions/route";
import * as libraryApi from "../app/api/site/[slug]/me/content/route";
import * as purchasesApi from "../app/api/site/[slug]/me/purchases/route";
import * as tasksApi from "../app/api/admin/tasks/route";
import * as newsletterApi from "../app/api/site/[slug]/newsletter/subscribe/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const mail: any[] = [];
(EmailService as any).sendEmail = async (m: any) => (mail.push(m), { success: true, provider: "SMTP" });

/** Who is using the website. The admin API reads a bearer token instead. */
let visitor: { id: string; email: string; role: string; companyId?: string | null } | null = null;
Object.defineProperty(nextAuth, "getServerSession", { value: async () => (visitor ? { user: visitor } : null), configurable: true });

// ---------------------------------------------------------------- pretend gateways and storage
const mpesaAnswers = new Map<string, { code: string; desc: string }>();
const cards = new Map<string, any>();
let prompts = 0;
let promptKeys: string[] = [];
const AUDIO_BYTES = 10_000;
globalThis.fetch = (async (input: any, init: any = {}) => {
  const target = String(input?.url || input);
  const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  if (target.startsWith("https://mpesa.test/oauth")) {
    promptKeys.push(Buffer.from(String(init.headers.Authorization).replace("Basic ", ""), "base64").toString());
    return json({ access_token: "t" });
  }
  if (target.endsWith("/processrequest")) {
    const id = `ws_${++prompts}_${randomBytes(4).toString("hex")}`;
    return json({ ResponseCode: "0", CheckoutRequestID: id, MerchantRequestID: `m_${id}` });
  }
  if (target.includes("/stkpushquery/")) {
    const answer = mpesaAnswers.get(JSON.parse(init.body).CheckoutRequestID);
    return answer ? json({ ResponseCode: "0", ResultCode: answer.code, ResultDesc: answer.desc }) : json({ errorMessage: "The transaction is being processed" }, 500);
  }
  if (target.startsWith("https://api.paystack.co/transaction/verify/")) {
    const card = cards.get(decodeURIComponent(target.split("/").pop()!));
    return card ? json({ status: true, data: card }) : json({ status: false }, 404);
  }
  if (target.includes("mediabucket.s3") && init.headers?.Range) {
    const [from, to] = init.headers.Range.replace("bytes=", "").split("-").map(Number);
    return new Response(new Uint8Array(to - from + 1), { status: 206, headers: { "content-range": `bytes ${from}-${to}/${AUDIO_BYTES}`, "content-type": "audio/mpeg" } });
  }
  throw new Error(`network blocked in tests: ${target}`);
}) as any;

// ---------------------------------------------------------------- people and stores
const id = () => randomBytes(12).toString("hex");
let ip = 0;
async function person(role: string, companyId: string | null, name = role) {
  const user = id();
  const email = `${user}@example.com`;
  await prisma.$runCommandRaw({
    insert: "User",
    documents: [{ _id: { $oid: user }, name, email, role, status: "ACTIVE", isActive: true, authVersion: 1, ...(companyId ? { companyId: { $oid: companyId } } : {}) }],
  });
  const token = await encode({ token: { id: user, sub: user, name, email, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email, name, role, companyId };
}
type Person = Awaited<ReturnType<typeof person>>;
const browse = (p: Person | null) => (visitor = p && { id: p.user, email: p.email, role: p.role, companyId: p.companyId });

async function staff(companyId: string, name: string, permissions: string[]) {
  const p = await person("STAFF", companyId, name);
  const role = await prisma.role.create({ data: { name: `${name}-${id()}`, companyId, permissions } as any });
  await prisma.staffProfile.create({ data: { userId: p.user, companyId, jobTitle: name, department: "Studio", roleId: role.id, accessScope: "COMPANY" } as any });
  return p;
}
async function store(extra: Record<string, any> = {}) {
  const companyId = id();
  const owner = await person("ADMIN", companyId, "Owner");
  await prisma.$runCommandRaw({
    insert: "Company",
    documents: [{ _id: { $oid: companyId }, name: "Test Studio", slug: `m${companyId}`, category: "Media & Entertainment", currency: "KES", contactEmail: "studio@example.com", userId: { $oid: owner.user }, ...extra }] as any,
  });
  return { id: companyId, slug: `m${companyId}`, owner };
}
type Store = Awaited<ReturnType<typeof store>>;

interface Call { who?: Person; params?: any; query?: Record<string, string>; body?: any }
async function call(handler: any, method: string, { who, params, query, body }: Call = {}) {
  const target = new URL("http://localhost/api/admin/x");
  for (const [k, v] of Object.entries(query || {})) target.searchParams.set(k, v);
  const req = new NextRequest(target, {
    method,
    headers: { "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`, ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  } as any);
  const res: Response = await handler(req, { params: Promise.resolve(params || {}) });
  const isJson = (res.headers.get("content-type") || "").includes("json");
  return { status: res.status, json: isJson ? await res.json() : null, res };
}
const FILE = "https://mediabucket.s3.amazonaws.com/companies/x/videos/clip.mp4";
async function addVideo(s: Store, extra: Record<string, any> = {}) {
  const r = await call(videosApi.POST, "POST", { who: s.owner, body: { title: "Clip", url: `${FILE}?v=${id()}`, status: "PUBLISHED", ...extra } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data;
}
const catalogue = async (s: Store, query = {}) => (await call(publicApi.GET, "GET", { params: { slug: s.slug }, query })).json;
const titles = async (s: Store, query = {}) => (await catalogue(s, query)).data.map((i: any) => i.title);
const access = (contentType: string, contentId: string) => call(accessApi.GET, "GET", { query: { contentType, contentId } });
const stream = (contentType: string, contentId: string, more = {}) => call(streamApi.GET, "GET", { query: { contentType, contentId, ...more } });
const buy = (contentType: string, contentId: string, more = {}) => call(checkoutApi.POST, "POST", { body: { contentType, contentId, phoneNumber: "0712345678", ...more } });
/** Safaricom calls back after the customer answered. */
const answer = async (checkoutRequestId: string, paid: boolean) => {
  mpesaAnswers.set(checkoutRequestId, paid ? { code: "0", desc: "Processed" } : { code: "1032", desc: "Cancelled by user" });
  return processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: checkoutRequestId, ResultCode: 0 } } }, { attempts: 1 });
};
const refund = (who: Person, body: any) => call(refundApi.POST, "POST", { who, body: { note: "M-Pesa SAB12", requestId: id(), ...body } });
/** Paystack reports money it sent back. */
const gatewayRefund = async (reference: string, amount: number, refundId: string, secret = "sk_platform") => {
  const body = JSON.stringify({ event: "refund.processed", data: { id: refundId, transaction_reference: reference, amount: amount * 100, currency: "KES" } });
  const res = await paystackWebhook(new Request("http://localhost/api/webhooks/paystack", {
    method: "POST", body, headers: { "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex"), "x-forwarded-for": `10.9.${++ip >> 8}.${ip & 255}` },
  }));
  return res.status;
};
async function until(what: string, probe: () => any) {
  for (let i = 0; i < 100; i++) {
    const v = await probe();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
const failures: string[] = [];
async function check(name: string, run: () => Promise<void>) {
  if (only && !only.test(name)) return;
  browse(null);
  try {
    await run();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err: any) {
    failures.push(name);
    console.error(`FAIL  ${name}\n      ${String(err?.stack || err).split("\n").slice(0, 6).join("\n      ")}`);
  }
}

/** Making a collection can take seconds on a new database, which would count against the first request. */
async function prepareDatabase() {
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  const need = ["User", "Company", "Role", "StaffProfile", "MediaAsset", "Video", "VideoAlbum", "Photo", "PhotoAlbum", "Content", "Podcast", "Blog", "ProductCategory", "Tag", "Sponsor", "Inquiry", "NewsletterSubscriber",
    "ContentAccess", "MembershipPlan", "ProductInteractionEvent", "MpesaPrompt", "PaymentSettings", "StoreSettlementBalance", "TransactionLedger", "PaymentException", "CustomerOrder", "Payment", "AuditLog", "Task"];
  for (const name of need) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
}

async function main() {
  await prepareDatabase();
  // ================================================================ A. publishing
  await check("A1 an uploaded video album is saved, published, edited, unpublished and deleted", async () => {
    const s = await store();
    // What the older screen sent: READY was never a video status and used to fail every upload.
    const old = await call(videoAlbumsApi.POST, "POST", { who: s.owner, body: { title: "Old screen", videoDetails: [{ url: FILE, thumbnailUrl: FILE, duration: "60", status: "READY" }] } });
    assert.equal(old.status, 201, JSON.stringify(old.json));
    assert.equal(old.json.data.videos[0].status, "DRAFT");
    assert.equal(old.json.data.videos[0].thumbnailUrl, "", "a video file is not a picture");
    assert.deepEqual(await titles(s), [], "drafts stay off the website");

    const video = old.json.data.videos[0];
    const put = (body: any) => call(videoApi.PUT, "PUT", { who: s.owner, params: { id: video.id }, body });
    assert.equal((await put({ status: "PUBLISHED", title: "Trailer" })).status, 200);
    assert.deepEqual(await titles(s), ["Trailer"]);
    assert.equal((await put({ url: "https://mediabucket.s3.amazonaws.com/new.mp4" })).json.data.url, "https://mediabucket.s3.amazonaws.com/new.mp4");
    assert.equal((await put({ status: "DRAFT" })).status, 200);
    assert.deepEqual(await titles(s), []);
    assert.equal((await stream("VIDEO", video.id)).status, 404, "an unpublished video cannot be played by id");

    assert.equal((await call(videoAlbumApi.DELETE, "DELETE", { who: s.owner, params: { id: old.json.data.id } })).status, 200);
    assert.equal(await prisma.video.count({ where: { companyId: s.id } }), 0);
    assert.equal(await prisma.mediaAsset.count({ where: { companyId: s.id } }), 0, "no library record is left behind");
  });
  await check("A2 a refused upload leaves no empty album, and one file is one library record", async () => {
    const s = await store();
    const bad = await call(videoAlbumsApi.POST, "POST", { who: s.owner, body: { title: "Bad", videoDetails: [{ url: "blob:http://localhost/123" }] } });
    assert.equal(bad.status, 400);
    assert.equal(await prisma.videoAlbum.count({ where: { companyId: s.id } }), 0);
    await prisma.mediaAsset.create({ data: { companyId: s.id, type: "VIDEO", status: "PENDING", url: FILE } });
    await addVideo(s, { url: FILE });
    assert.equal(await prisma.mediaAsset.count({ where: { companyId: s.id } }), 1);
  });
  await check("A3 galleries: create, add and remove photos, show on the website", async () => {
    const s = await store();
    const made = await call(photoAlbumsApi.POST, "POST", { who: s.owner, body: { title: "Backstage", photoUrls: ["https://x.test/1.jpg"] } });
    const album = made.json.data;
    assert.equal(made.status, 201);
    const photo = await call(photosApi.POST, "POST", { who: s.owner, body: { albumId: album.id, imageUrl: "https://x.test/2.jpg" } });
    assert.equal(photo.status, 201, JSON.stringify(photo.json));
    assert.deepEqual(await titles(s, { type: "GALLERY" }), ["Backstage"]);
    assert.equal((await access("PHOTO_ALBUM", album.id)).json.photos.length, 2);
    assert.equal((await call(photoApi.DELETE, "DELETE", { who: s.owner, params: { id: photo.json.data.id } })).status, 200);
    assert.equal((await call(photoAlbumsApi.GET, "GET", { who: s.owner })).json.data[0].photos.length, 1);
    assert.equal((await call(photoAlbumApi.DELETE, "DELETE", { who: s.owner, params: { id: album.id } })).status, 200);
    assert.deepEqual(await titles(s), []);
  });
  await check("A4 scheduled items open by themselves; drafts and archived items never show", async () => {
    const s = await store();
    const make = (body: any) => call(contentsApi.POST, "POST", { who: s.owner, body });
    const soon = await make({ title: "Tomorrow", status: "Scheduled", publishDate: new Date(Date.now() + 86_400_000).toISOString() });
    assert.equal(soon.status, 201, JSON.stringify(soon.json));
    assert.equal((await make({ title: "No date", status: "Scheduled" })).status, 400);
    const live = await make({ title: "Live", status: "Published" });
    await make({ title: "Draft", status: "Draft" });
    await make({ title: "Gone", status: "Archived" });
    assert.deepEqual(await titles(s), ["Live"]);
    assert.equal((await access("CONTENT", soon.json.data.id)).status, 404);
    await prisma.content.update({ where: { id: soon.json.data.id }, data: { publishDate: new Date(Date.now() - 1000) } });
    assert.deepEqual((await titles(s)).sort(), ["Live", "Tomorrow"]);
    // Taking it down must not leave the old `published` flag behind.
    await call(contentApi.PUT, "PUT", { who: s.owner, params: { id: live.json.data.id }, body: { status: "Draft" } });
    assert.deepEqual(await titles(s), ["Tomorrow"]);
  });
  await check("A5 records saved before prices existed still read, and count as free", async () => {
    const s = await store();
    const [asset, album, video] = [id(), id(), id()];
    const now = { $date: new Date().toISOString() } as any;
    await prisma.$runCommandRaw({ insert: "MediaAsset", documents: [{ _id: { $oid: asset }, companyId: { $oid: s.id }, type: "VIDEO", source: "UPLOAD", status: "READY", approvalStatus: "APPROVED", url: FILE, createdAt: now, updatedAt: now }] });
    await prisma.$runCommandRaw({ insert: "VideoAlbum", documents: [{ _id: { $oid: album }, title: "Old", companyId: { $oid: s.id }, tags: [], createdAt: now, updatedAt: now }] });
    await prisma.$runCommandRaw({ insert: "Video", documents: [{ _id: { $oid: video }, title: "Old clip", mediaAssetId: { $oid: asset }, albumId: { $oid: album }, companyId: { $oid: s.id }, status: "PUBLISHED", views: 3, tags: [], createdAt: now, updatedAt: now }] });
    const [card] = (await catalogue(s)).data;
    assert.deepEqual([card.title, card.isPremium, card.price], ["Old clip", false, 0]);
    assert.equal((await access("VIDEO", video)).json.hasAccess, true);
  });
  await check("A6 search, category, type and featured picks narrow the list", async () => {
    const s = await store();
    const a = await addVideo(s, { title: "Lake (part 1)", tags: ["Nature"] });
    await addVideo(s, { title: "City" });
    await call(contentsApi.POST, "POST", { who: s.owner, body: { title: "Lake story", status: "Published", category: "nature" } });
    assert.deepEqual((await titles(s, { search: "lake" })).sort(), ["Lake (part 1)", "Lake story"]);
    assert.deepEqual(await titles(s, { search: "(part" }), ["Lake (part 1)"], "special characters are plain text");
    assert.deepEqual((await titles(s, { category: "Nature" })).sort(), ["Lake (part 1)", "Lake story"]);
    assert.deepEqual(await titles(s, { category: "Nature", type: "VIDEO" }), ["Lake (part 1)"]);
    const picks = (await call(picksApi.GET, "GET", { who: s.owner })).json.data;
    assert.deepEqual(new Set(picks.map((p: any) => p.type)), new Set(["Video", "Content"]));
    assert.equal((await call(picksApi.POST, "POST", { who: s.owner, body: { id: a.id, type: "Video", isFeatured: true } })).status, 200);
    assert.deepEqual(await titles(s, { featured: "1" }), ["Lake (part 1)"]);
  });
  await check("A7 a takedown or an ended licence removes a video at once", async () => {
    const s = await store();
    const v = await addVideo(s);
    const { mediaAssetId } = await prisma.video.findUniqueOrThrow({ where: { id: v.id } });
    const set = (rights: any) => call(rightsApi.PUT, "PUT", { who: s.owner, body: { mediaAssetId, rights } });
    assert.equal((await set({ takedownStatus: "TAKEDOWN_ACTIVE" })).status, 200);
    assert.deepEqual(await titles(s), []);
    assert.equal((await stream("VIDEO", v.id)).status, 403);
    await set({ takedownStatus: "NONE", expiresAt: "2020-01-01" });
    assert.equal((await buy("VIDEO", v.id)).status, 403);
  });

  // ================================================================ B. staff
  await check("B1 an editor publishes, an author only looks, a cashier gets nothing", async () => {
    const s = await store();
    const editor = await staff(s.id, "Editor", ["dashboard.view", "cms.view", "cms.publish"]);
    const author = await staff(s.id, "Author", ["dashboard.view", "cms.view"]);
    const cashier = await staff(s.id, "Cashier", ["dashboard.view", "pos.view"]);
    const post = (who: Person) => call(videosApi.POST, "POST", { who, body: { title: `By ${who.name}`, url: FILE, status: "PUBLISHED" } });
    const made = await post(editor);
    assert.equal(made.status, 201, JSON.stringify(made.json));
    assert.deepEqual([(await post(author)).status, (await post(cashier)).status], [403, 403]);
    assert.equal((await call(videosApi.GET, "GET", { who: author })).status, 200);
    assert.equal((await call(videosApi.GET, "GET", { who: cashier })).status, 403);
    assert.deepEqual(await titles(s), ["By Editor"]);
    assert.equal((await call(videosApi.GET, "GET", { who: s.owner })).json.data[0].title, "By Editor", "the owner sees the work");
    assert.equal((await prisma.video.findUniqueOrThrow({ where: { id: made.json.data.id } })).userId, editor.user, "and whose it is");
    assert.equal((await call(profileApi.PUT, "PUT", { who: author, body: { mode: "PUBLISHER" } })).status, 403);

    const paid = await addVideo(s, { title: "Paid draft", status: "DRAFT", isPremium: true, price: 100 });
    browse(author);
    assert.equal((await stream("VIDEO", paid.id)).status, 200, "content staff preview drafts");
    browse(cashier);
    assert.equal((await stream("VIDEO", paid.id)).status, 404, "other staff do not");
  });

  await check("B2 work is given to a person, who sees only theirs, moves it, and the manager hears", async () => {
    const s = await store();
    const [editor, author] = [await staff(s.id, "Editor", ["dashboard.view", "cms.publish"]), await staff(s.id, "Author", ["dashboard.view", "cms.view"])];
    const outsider = await store();
    const api = (m: "GET" | "POST" | "PATCH" | "DELETE", who: Person, rest: any = {}) => call(tasksApi[m], m, { who, ...rest });
    const team = (await api("GET", s.owner, { query: { team: "1" } })).json.data;
    assert.deepEqual(new Set(team.map((p: any) => p.id)), new Set([s.owner.user, editor.user, author.user]));
    assert.equal((await api("POST", s.owner, { body: { taskName: "x", assignedToId: outsider.owner.user } })).status, 400);
    const task = (await api("POST", s.owner, { body: { taskName: "Cut the trailer", assignedToId: editor.user } })).json.data;
    await api("POST", s.owner, { body: { taskName: "Not theirs" } });
    await until("the notice", () => notices.some((n) => n.eventType === "TASK_ASSIGNED" && n.recipientPolicy.userIds[0] === editor.user));
    assert.deepEqual((await api("GET", editor)).json.data.map((t: any) => t.taskName), ["Cut the trailer"]);
    assert.deepEqual((await api("GET", author)).json.data, []);
    assert.equal((await api("PATCH", editor, { body: { id: task.id, status: "COMPLETED" } })).status, 200);
    await until("the manager's notice", () => notices.some((n) => n.eventType === "TASK_UPDATED" && n.recipientPolicy.userIds[0] === s.owner.user));
    assert.equal((await api("PATCH", editor, { body: { id: task.id, assignedToId: author.user } })).status, 403);
    assert.equal((await api("PATCH", author, { body: { id: task.id, status: "PENDING" } })).status, 404);
    assert.equal((await api("POST", editor, { body: { taskName: "y" } })).status, 403);
    assert.equal((await api("DELETE", outsider.owner, { query: { id: task.id } })).status, 404);
  });

  // ================================================================ C. customers
  await check("C1 likes, saved items and views are kept once per person and shown back", async () => {
    const s = await store();
    const v = await addVideo(s);
    const fan = await person("USER", null, "Fan");
    const act = (action: string) => call(libraryApi.POST, "POST", { params: { slug: s.slug }, body: { action, contentType: "VIDEO", contentId: v.id } });
    assert.equal((await act("like")).status, 401);
    browse(fan);
    await act("like");
    assert.deepEqual((await act("like")).json, { success: true, likes: 1, liked: true, bookmarked: false });
    await act("bookmark");
    const views = async () => (await prisma.video.findUniqueOrThrow({ where: { id: v.id } })).views;
    await stream("VIDEO", v.id);
    await until("the first view to be counted", async () => (await views()) === 1);
    await stream("VIDEO", v.id);
    await new Promise((r) => setTimeout(r, 300));
    const lib = await until("the view", async () => {
      const r = await call(libraryApi.GET, "GET", { params: { slug: s.slug } });
      return r.json.history?.length ? r : null;
    });
    assert.deepEqual([lib.json.bookmarked.length, lib.json.liked.length, lib.json.history.length], [1, 1, 1]);
    assert.equal(await views(), 1, "a repeat on the same day is not a new view");
    assert.equal((await act("unlike")).json.likes, 0);
    const stats = (await call(analyticsApi.GET, "GET", { who: s.owner })).json.data;
    assert.equal(stats.overview[0].value, "1");
    assert.equal(stats.topContent.data[0], 1);
  });
  await check("C2 an enquiry and a newsletter signup reach the store", async () => {
    const s = await store();
    const sent = await call(inquiriesApi.POST, "POST", { body: { companyId: s.id, clientName: "Asha", clientEmail: "asha@example.com", message: "Can you film our event?" } });
    assert.equal(sent.status, 201, JSON.stringify(sent.json));
    const seen = (await call(inquiriesApi.GET, "GET", { who: s.owner })).json.data;
    assert.match(JSON.stringify(seen), /film our event/);
    assert.ok(await until("the notice", () => notices.some((n) => n.companyId === s.id && /Asha/.test(n.title))));
    assert.equal((await call(newsletterApi.POST, "POST", { params: { slug: s.slug }, body: { email: "asha@example.com" } })).status, 201);
    assert.equal(await prisma.newsletterSubscriber.count({ where: { companyId: s.id } }), 1);
  });

  // ================================================================ D. paid items
  await check("D1 M-Pesa: nothing opens until Safaricom confirms; then the buyer, the team and the balance know", async () => {
    const s = await store();
    const v = await addVideo(s, { title: "Feature film", isPremium: true, price: 500 });
    assert.deepEqual([(await access("VIDEO", v.id)).json.requiresLogin, (await stream("VIDEO", v.id)).status, (await buy("VIDEO", v.id)).status], [true, 403, 401]);
    const buyer = await person("USER", null, "Buyer");
    browse(buyer);
    promptKeys = [];
    const started = await buy("VIDEO", v.id, { price: 1, amount: 1 });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    assert.deepEqual([started.json.pending, started.json.hasAccess, started.json.amount], [true, false, 500]);
    assert.deepEqual(promptKeys, ["k:s"], "a store without its own gateway uses the platform's M-Pesa keys");
    assert.equal((await stream("VIDEO", v.id)).status, 403);
    const again = await buy("VIDEO", v.id);
    assert.equal(again.json.checkoutRequestId, started.json.checkoutRequestId, "a second click does not send a second prompt");

    // Anyone can post a callback that says "paid".
    await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: started.json.checkoutRequestId, ResultCode: 0 } } }, { attempts: 1 });
    assert.equal((await access("VIDEO", v.id)).json.hasAccess, false);

    await answer(started.json.checkoutRequestId, true);
    await answer(started.json.checkoutRequestId, true);
    assert.equal((await access("VIDEO", v.id)).json.hasAccess, true);
    assert.match((await stream("VIDEO", v.id)).json.streamUrl, /X-Amz-Expires=900/);
    const balance = await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: s.id } });
    const entries = await prisma.transactionLedger.findMany({ where: { companyId: s.id } });
    assert.equal(entries.filter((e) => e.entryType === "COLLECTION_CUSTOMER").length, 1, "credited once");
    assert.equal(balance.availableBalance, entries.find((e) => e.entryType === "COLLECTION_CUSTOMER")!.amount);
    assert.ok(balance.availableBalance > 0 && balance.availableBalance <= 500);
    await until("the team's notice", () => notices.some((n) => n.companyId === s.id && /Feature film/.test(n.title)));
    await until("the receipt", () => mail.some((m) => JSON.stringify(m).includes(buyer.email) && /Feature film/.test(JSON.stringify(m))));
    assert.equal((await buy("VIDEO", v.id)).json.hasAccess, true, "nobody pays twice");
    assert.equal(await prisma.contentAccess.count({ where: { userId: buyer.user } }), 1);

    const lib = await call(libraryApi.GET, "GET", { params: { slug: s.slug } });
    assert.deepEqual([lib.status, lib.json.subscribed?.[0]?.title], [200, "Feature film"]);
    const paid = await call(purchasesApi.GET, "GET", { params: { slug: s.slug } });
    assert.deepEqual([paid.status, paid.json.totalSpent, paid.json.currency], [200, 500, "KES"]);
    browse(await person("USER", null, "Someone else"));
    assert.equal((await stream("VIDEO", v.id)).status, 403);
  });
  await check("D2 a cancelled payment says so and can be tried again", async () => {
    const s = await store();
    const v = await addVideo(s, { isPremium: true, price: 50 });
    browse(await person("USER", null, "Buyer"));
    const first = await buy("VIDEO", v.id);
    await answer(first.json.checkoutRequestId, false);
    const state = (await access("VIDEO", v.id)).json;
    assert.deepEqual([state.hasAccess, state.paymentStatus], [false, "FAILED"]);
    assert.equal(await prisma.storeSettlementBalance.count({ where: { companyId: s.id } }), 0);
    const second = await buy("VIDEO", v.id);
    assert.notEqual(second.json.checkoutRequestId, first.json.checkoutRequestId);
    assert.equal((await buy("VIDEO", v.id, { phoneNumber: "12" })).status, 200, "the open prompt answers");
    const other = await addVideo(s, { isPremium: true, price: 50 });
    assert.equal((await buy("VIDEO", other.id, { phoneNumber: "12" })).status, 400);
    assert.equal((await buy("VIDEO", other.id, { paymentMethod: "FREE_PASS" })).status, 400);
  });
  await check("D3 a card payment buys one thing once, at its price, in its currency", async () => {
    const s = await store();
    const [a, b] = [await addVideo(s, { isPremium: true, price: 300 }), await addVideo(s, { isPremium: true, price: 300 })];
    const plan = await prisma.membershipPlan.create({ data: { companyId: s.id, name: "Pass", price: 300 } });
    browse(await person("USER", null, "Buyer"));
    const card = (contentId: string, reference: string) => buy("VIDEO", contentId, { paymentMethod: "CARD", reference });
    const join = (reference: string) => call(subscribeApi.POST, "POST", { params: { slug: s.slug }, body: { planId: plan.id, paymentMethod: "PAYSTACK", reference } });
    const [low, naira, good] = [id(), id(), id()];
    cards.set(low, { status: "success", amount: 100, currency: "KES" });
    cards.set(naira, { status: "success", amount: 30000, currency: "NGN" });
    cards.set(good, { status: "success", amount: 30000, currency: "KES" });
    assert.deepEqual([(await card(a.id, low)).status, (await card(a.id, naira)).status, (await card(a.id, "none")).status], [402, 402, 402]);
    const both = await Promise.all([card(a.id, good), card(b.id, good)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await join(good)).status, 409, "nor a membership with the same payment");
    assert.equal(await prisma.contentAccess.count({ where: { orderId: good } }), 1);
  });
  await check("D4 a paid album is not free through an item that shows it, and an article opens what it sells", async () => {
    const s = await store();
    const album = (await call(videoAlbumsApi.POST, "POST", { who: s.owner, body: { title: "Series", videoDetails: [{ title: "Ep 1", url: FILE, status: "PUBLISHED" }] } })).json.data;
    const blog = await prisma.blog.create({ data: { companyId: s.id, title: "Series pass", slug: `p${id()}`, content: "x", status: "PUBLISHED", isPremium: true, price: 900, videoAlbumId: album.id } });
    const item = (await call(contentsApi.POST, "POST", { who: s.owner, body: { title: "Watch the series", status: "Published", videoAlbumId: album.id } })).json.data;
    for (const [kind, key] of [["VIDEO", album.videos[0].id], ["CONTENT", item.id]]) {
      const state = (await access(kind, key)).json;
      assert.deepEqual([state.hasAccess, state.price], [false, 900], kind);
      assert.equal((await stream(kind, key)).status, 403, kind);
    }
    assert.ok((await catalogue(s)).data.every((i: any) => i.isPremium), "the list shows the same price");
    const buyer = await person("USER", null, "Buyer");
    await prisma.contentAccess.create({ data: { companyId: s.id, userId: buyer.user, contentType: "BLOG", contentId: blog.id, amount: 900, paymentStatus: "COMPLETED" } });
    browse(buyer);
    assert.equal((await stream("VIDEO", album.videos[0].id)).status, 200);
    assert.equal((await stream("CONTENT", item.id)).status, 200);
  });
  await check("D5 a paid gallery hides its photos, a free one shows them; a price is needed to charge", async () => {
    const s = await store();
    const make = (body: any) => call(photoAlbumsApi.POST, "POST", { who: s.owner, body: { title: "Shoot", photoUrls: ["https://x.test/1.jpg", "https://x.test/2.jpg"], ...body } });
    assert.equal((await make({ isPremium: true })).status, 400);
    const album = (await make({ isPremium: true, price: 200 })).json.data;
    const state = (await access("PHOTO_ALBUM", album.id)).json;
    assert.deepEqual([state.hasAccess, state.photos, state.photoCount], [false, undefined, 2]);
    browse(await person("USER", null, "Buyer"));
    const paid = await buy("PHOTO_ALBUM", album.id);
    await answer(paid.json.checkoutRequestId, true);
    assert.equal((await access("PHOTO_ALBUM", album.id)).json.photos.length, 2);
    assert.match((await call(libraryApi.GET, "GET", { params: { slug: s.slug } })).json.subscribed[0].url, new RegExp(`/media/products/${album.id}$`));
  });
  await check("D6 a store with its own M-Pesa keeps its money: the platform credits nothing", async () => {
    const s = await store();
    await prisma.paymentSettings.create({ data: { company: { connect: { id: s.id } }, isGhubaEnabled: false, isMpesaEnabled: true, mpesaConsumerKey: "own", mpesaConsumerSecret: "secret", mpesaShortcode: "222222", mpesaPasskey: "p" } as any });
    const v = await addVideo(s, { isPremium: true, price: 80 });
    browse(await person("USER", null, "Buyer"));
    promptKeys = [];
    const r = await buy("VIDEO", v.id);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(promptKeys, ["own:secret"]);
    await answer(r.json.checkoutRequestId, true);
    assert.equal((await access("VIDEO", v.id)).json.hasAccess, true);
    assert.equal(await prisma.transactionLedger.count({ where: { companyId: s.id } }), 0);
  });

  await check("R1 staff record a refund: part keeps access, full ends it, once, and a late confirmation does not reopen it", async () => {
    const s = await store();
    const v = await addVideo(s, { title: "Returned film", isPremium: true, price: 500 });
    const buyer = await person("USER", null, "Buyer");
    browse(buyer);
    const started = await buy("VIDEO", v.id);
    const sale = await prisma.contentAccess.findFirstOrThrow({ where: { userId: buyer.user } });
    assert.equal((await refund(s.owner, { accessId: sale.id })).status, 409, "nothing was paid yet");
    await answer(started.json.checkoutRequestId, true);
    const credited = (await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: s.id } })).availableBalance;

    const [editor, cashier, stranger] = [await staff(s.id, "Editor", ["cms.view", "cms.publish"]), await staff(s.id, "Accounts", ["finance.view", "finance.transactions"]), (await store()).owner];
    assert.equal((await refund(editor, { accessId: sale.id })).status, 403);
    assert.ok([403, 404].includes((await refund(stranger, { accessId: sale.id })).status), "another store's payment");
    assert.equal((await refund(s.owner, { accessId: sale.id, amount: 501 })).status, 400);
    assert.equal((await refund(s.owner, { accessId: sale.id, note: "" })).status, 400);

    const requestId = id();
    const part = await refund(cashier, { accessId: sale.id, amount: 200, requestId });
    assert.deepEqual([part.status, part.json?.data?.full], [200, false], JSON.stringify(part.json));
    assert.equal((await refund(cashier, { accessId: sale.id, amount: 200, requestId })).json.data.refunded, 200, "a double click counts once");
    assert.equal((await stream("VIDEO", v.id)).status, 200);
    const race = await Promise.all([refund(s.owner, { accessId: sale.id, amount: 300 }), refund(s.owner, { accessId: sale.id, amount: 300 })]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409], "two people cannot both refund the rest");
    assert.deepEqual([(await access("VIDEO", v.id)).json.hasAccess, (await stream("VIDEO", v.id)).status], [false, 403]);
    await answer(started.json.checkoutRequestId, true);
    assert.equal((await stream("VIDEO", v.id)).status, 403);
    assert.equal((await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: s.id } })).availableBalance, credited, "the platform sent nothing back");

    await until("the buyer's email", () => mail.some((m) => JSON.stringify(m).includes(buyer.email) && /has been refunded/.test(JSON.stringify(m))));
    const paid = (await call(purchasesApi.GET, "GET", { params: { slug: s.slug } })).json;
    assert.equal(paid.totalSpent, 0);
    const shown = (await call(plansApi.GET, "GET", { who: s.owner })).json.data;
    assert.deepEqual([shown.canRefund, shown.recentSales[0].status, shown.recentSales[0].refunded, shown.recentSales[0].title], [true, "REFUNDED", 500, "Returned film"]);
    assert.equal((await buy("VIDEO", v.id)).json.pending, true, "it can be bought again");
  });
  await check("R2 a gateway refund ends access and takes the credit back once, also after staff recorded it", async () => {
    const s = await store();
    const buyCard = async () => {
      const v = await addVideo(s, { isPremium: true, price: 300 });
      const reference = id();
      cards.set(reference, { status: "success", amount: 30000, currency: "KES" });
      browse(await person("USER", null, "Buyer"));
      assert.equal((await buy("VIDEO", v.id, { paymentMethod: "CARD", reference })).json.hasAccess, true);
      return { v, reference, sale: await prisma.contentAccess.findFirstOrThrow({ where: { orderId: reference } }) };
    };
    const balance = async () => Math.round((await prisma.storeSettlementBalance.findUniqueOrThrow({ where: { companyId: s.id } })).availableBalance * 100) / 100;
    const first = await buyCard();
    const one = await balance();
    assert.ok(one > 0);
    assert.notEqual(await gatewayRefund(first.reference, 300, "forged", "wrong-key"), 200);
    assert.equal(await balance(), one);
    assert.equal(await gatewayRefund(first.reference, 100, `${first.reference}-a`), 200);
    assert.equal((await stream("VIDEO", first.v.id)).status, 200, "a part refund keeps access");
    for (let i = 0; i < 2; i++) assert.equal(await gatewayRefund(first.reference, 200, `${first.reference}-b`), 200);
    assert.deepEqual([(await stream("VIDEO", first.v.id)).status, await balance()], [403, 0]);

    const second = await buyCard();
    assert.equal((await refund(s.owner, { accessId: second.sale.id })).json.data.full, true);
    assert.equal(await balance(), one);
    assert.equal(await gatewayRefund(second.reference, 300, `${second.reference}-a`), 200);
    assert.equal(await balance(), 0, "the gateway did send the money, so the credit goes back");
    const row = await prisma.contentAccess.findUniqueOrThrow({ where: { id: second.sale.id } });
    assert.equal(row.paymentStatus, "REFUNDED");
  });
  await check("R3 a refunded membership closes what it opened and leaves the member count", async () => {
    const s = await store();
    const plan = await prisma.membershipPlan.create({ data: { companyId: s.id, name: "Pass", price: 300, hasDigitalAccess: true, durationDays: 30 } });
    const v = await addVideo(s, { isPremium: true, price: 500 });
    browse(await person("USER", null, "Member"));
    const r = await call(subscribeApi.POST, "POST", { params: { slug: s.slug }, body: { planId: plan.id, phoneNumber: "0712345678" } });
    await answer(r.json.checkoutRequestId, true);
    assert.equal((await stream("VIDEO", v.id)).status, 200);
    const listed = (await call(plansApi.GET, "GET", { who: s.owner })).json.data.recentSales[0];
    assert.deepEqual([listed.contentType, listed.title], ["MEDIA_SUBSCRIPTION", "Pass"]);
    assert.equal((await refund(s.owner, { accessId: listed.id })).json.data.full, true);
    assert.equal((await stream("VIDEO", v.id)).status, 403);
    assert.equal((await call(plansApi.GET, "GET", { who: s.owner })).json.data.summary.activeSubscribers, 0);
  });

  // ================================================================ E. memberships
  await check("E1 joining opens paid items, shows in the dashboard, and ends", async () => {
    const s = await store();
    const made = await call(plansApi.POST, "POST", { who: s.owner, body: { name: "All access", price: 1000, interval: "monthly", features: ["Everything"] } });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    const v = await addVideo(s, { isPremium: true, price: 500 });
    const member = await person("USER", null, "Member");
    browse(member);
    const join = () => call(subscribeApi.POST, "POST", { params: { slug: s.slug }, body: { planId: made.json.data.id, phoneNumber: "0712345678" } });
    const r = await join();
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal((await stream("VIDEO", v.id)).status, 403);
    await answer(r.json.checkoutRequestId, true);
    assert.equal((await stream("VIDEO", v.id)).status, 200);
    assert.equal((await access("VIDEO", v.id)).json.subscriptionPlan, "All access");
    const admin = (await call(plansApi.GET, "GET", { who: s.owner })).json.data;
    assert.deepEqual([admin.summary.activeSubscribers, admin.members[0].name, admin.summary.totalMrr], [1, "Member", 1000]);
    assert.equal((await getMediaDashboardData(s.id)).metrics.activeSubscriptionsCount, 1);

    // Paid again early: one member, twice the time.
    const more = await prisma.contentAccess.create({ data: { companyId: s.id, userId: member.user, contentType: "MEDIA_SUBSCRIPTION", contentId: made.json.data.id, amount: 1000, paymentStatus: "COMPLETED" } });
    const state = (await call(subscribeApi.GET, "GET", { params: { slug: s.slug } })).json.activeSubscription;
    assert.ok(new Date(state.expiresAt).getTime() > Date.now() + 59 * 86_400_000);
    assert.equal((await call(plansApi.GET, "GET", { who: s.owner })).json.data.summary.activeSubscribers, 1);
    await prisma.contentAccess.delete({ where: { id: more.id } });
    await prisma.contentAccess.updateMany({ where: { userId: member.user }, data: { createdAt: new Date(Date.now() - 31 * 86_400_000) } });
    assert.equal((await stream("VIDEO", v.id)).status, 403, "an ended membership opens nothing");
  });
  await check("E2 membership time: gaps, early renewals and plans that are gone", async () => {
    const day = 86_400_000;
    const now = new Date("2026-06-30T00:00:00Z");
    const plans = new Map([["p", { id: "p", name: "P", durationDays: 30 }]]);
    const paid = (daysAgo: number, contentId = "p") => ({ id: String(daysAgo), contentId, createdAt: new Date(now.getTime() - daysAgo * day) });
    const left = (list: any[]) => {
      const m = membershipOf(list, plans, now);
      return m.active ? Math.round((m.expiresAt!.getTime() - now.getTime()) / day) : 0;
    };
    assert.deepEqual([left([paid(10)]), left([paid(40)]), left([paid(25), paid(20)]), left([paid(100), paid(5)]), left([paid(1, "gone")]), left([])], [20, 0, 35, 25, 0, 0]);
  });

  // ================================================================ F. podcasts
  await check("F1 episodes: audio uploads, categories, release dates, editing and deleting", async () => {
    assert.ok(MEDIA_RULES.video.allowedMimes.includes("audio/mpeg"));
    const s = await store();
    const category = await prisma.productCategory.create({ data: { name: "Talk", slug: `t${id()}`, companyId: s.id, description: "", longDescription: "", seoTitle: "", seoDescription: "", createdBy: "t", updatedBy: "t", status: "ACTIVE", subcategories: [], imageAlt: "", localization: {}, productCount: 0, attributes: {} } as any });
    const episode = (extra = {}) => ({ title: "Ep", description: "d", audioUrl: "https://mediabucket.s3.amazonaws.com/ep.mp3", duration: 100, episodeNumber: 1, releaseDate: "2026-01-01", creatorId: s.id, creatorType: "admin", podcastId: "pod_1", categories: [category.id], tags: [], ...extra });
    const made = await call(podcastsApi.POST, "POST", { who: s.owner, body: episode() });
    assert.equal(made.status, 201, JSON.stringify(made.json));
    assert.equal((await call(podcastsApi.POST, "POST", { who: s.owner, body: episode({ title: "Later", releaseDate: "2099-01-01" }) })).status, 201);
    assert.deepEqual(await titles(s), ["Ep"]);
    const params = { id: made.json.data.id };
    assert.equal((await call(podcastApi.PUT, "PUT", { who: s.owner, params, body: { title: "Ep one" } })).status, 200);
    assert.deepEqual((await call(podcastsApi.GET, "GET", { who: s.owner })).json.data.map((p: any) => p.title), ["Later", "Ep one"]);
    const other = await store();
    assert.equal((await call(podcastApi.DELETE, "DELETE", { who: other.owner, params })).status, 404);
    assert.equal((await call(podcastApi.DELETE, "DELETE", { who: s.owner, params })).status, 200);
  });
  await check("F2 a paid recording never reaches a visitor's page; the preview is cut on the server", async () => {
    const s = await store();
    const p = await prisma.podcast.create({ data: { companyId: s.id, creatorId: s.id, creatorType: "admin", podcastId: id(), title: "Paid", description: "d", audioUrl: "https://mediabucket.s3.amazonaws.com/secret.mp3", duration: 100, releaseDate: new Date("2026-01-01"), isPremium: true, price: 20, previewDuration: 30 } });
    const home = await prisma.company.findUniqueOrThrow({ where: { id: s.id }, include: { Podcast: (pageDataInclude() as any).Podcast } });
    assert.equal((home as any).Podcast.length, 1);
    assert.doesNotMatch(JSON.stringify([home, (await catalogue(s)).data]), /secret\.mp3/);
    assert.equal((await stream("PODCAST", p.id)).status, 403);
    const preview = await stream("PODCAST", p.id, { preview: "1" });
    assert.equal(preview.status, 200);
    assert.equal((await preview.res.arrayBuffer()).byteLength, AUDIO_BYTES * 0.3);
  });

  // ================================================================ G. two companies
  await check("G1 one store cannot see, change or link to another's media", async () => {
    const [a, b] = [await store(), await store()];
    const v = await addVideo(a, { title: "Private cut", status: "DRAFT" });
    const album = (await call(photoAlbumsApi.POST, "POST", { who: a.owner, body: { title: "A shots", photoUrls: ["https://x.test/a.jpg"] } })).json.data;
    const item = (await call(contentsApi.POST, "POST", { who: a.owner, body: { title: "A draft" } })).json.data;
    const plan = (await call(plansApi.POST, "POST", { who: a.owner, body: { name: "A plan", price: 1 } })).json.data;
    for (const [name, handler] of Object.entries({ videos: videosApi.GET, albums: videoAlbumsApi.GET, galleries: photoAlbumsApi.GET, photos: photosApi.GET, content: contentsApi.GET, schedule: scheduleApi.GET, picks: picksApi.GET, plans: plansApi.GET })) {
      const own = await call(handler, "GET", { who: b.owner });
      assert.equal(own.status, 200, name);
      assert.doesNotMatch(JSON.stringify(own.json), /Private cut|A shots|A draft|A plan|x\.test\/a/, name);
      assert.equal((await call(handler, "GET", { who: b.owner, query: { companyId: a.id } })).status, 403, name);
    }
    const attempts: Array<[string, any]> = [
      ["video", call(videoApi.PUT, "PUT", { who: b.owner, params: { id: v.id }, body: { title: "x" } })],
      ["video delete", call(videoApi.DELETE, "DELETE", { who: b.owner, params: { id: v.id } })],
      ["album", call(videoAlbumApi.DELETE, "DELETE", { who: b.owner, params: { id: v.albumId } })],
      ["gallery", call(photoAlbumApi.PUT, "PUT", { who: b.owner, params: { id: album.id }, body: { title: "x" } })],
      ["photo", call(photoApi.DELETE, "DELETE", { who: b.owner, params: { id: album.photos[0].id } })],
      ["add photo", call(photosApi.POST, "POST", { who: b.owner, body: { albumId: album.id, imageUrl: "https://x.test/b.jpg" } })],
      ["content", call(contentApi.PUT, "PUT", { who: b.owner, params: { id: item.id }, body: { title: "x" } })],
      ["link", call(contentsApi.POST, "POST", { who: b.owner, body: { title: "Steal", photoAlbumId: album.id } })],
      ["schedule", call(scheduleApi.PATCH, "PATCH", { who: b.owner, body: { id: item.id, type: "Article", title: "x" } })],
      ["pick", call(picksApi.POST, "POST", { who: b.owner, body: { id: v.id, type: "Video", isFeatured: true } })],
      ["plan", call(plansApi.PATCH, "PATCH", { who: b.owner, body: { id: plan.id, price: 0 } })],
    ];
    for (const [name, attempt] of attempts) assert.equal((await attempt).status, 404, name);
    assert.equal((await prisma.content.findUniqueOrThrow({ where: { id: item.id } })).title, "A draft");
    browse(b.owner);
    assert.equal((await stream("VIDEO", v.id)).status, 404, "another store's owner is a visitor here");
    assert.equal(await getMediaItem("VIDEO", v.id, b.id), null);
    const customer = await person("USER", a.id, "Customer");
    assert.equal((await call(videosApi.GET, "GET", { who: customer })).status, 403);
    assert.equal((await call(videosApi.GET, "GET")).status, 401);
  });

  // ================================================================ H. website and builder
  await check("H1 sponsors: active ones show with a link, and no contact details", async () => {
    const s = await store();
    const add = (body: any) => call(sponsorsApi.POST, "POST", { who: s.owner, body: { contactName: "Pat", contactEmail: "pat@secret.test", websiteUrl: "https://brand.test", ...body } });
    assert.equal((await add({ companyName: "Brand" })).status, 201);
    await add({ companyName: "Script", websiteUrl: "javascript:alert(1)" });
    const { sponsors } = await catalogue(s);
    assert.deepEqual(sponsors.map((x: any) => x.name), ["Brand"]);
    assert.doesNotMatch(JSON.stringify(sponsors), /secret|Pat/);
  });
  await check("H2 the home page invents nothing, and the builder's sections each find their own", async () => {
    const wrap = (node: any, initial: any, editor = false) =>
      renderToStaticMarkup(createElement(StoreContextProvider as any, { initialData: initial, initialStoreFormData: initial, value: initial }, createElement(EditableContentProvider as any, { isEditorMode: editor }, node)));
    const page = { name: "Test Studio", slug: "x", heroSlides: [], testimonials: [{ id: "1", quote: "Pending words", status: "PENDING" }], faqs: [], StoreCategory: [] };
    const html = wrap(createElement(MediaSite as any, { pageData: page, companyId: "x" }), page);
    assert.doesNotMatch(html, /unsplash|Enterprise|Precision Medicine|Digital Transformation|500\+|Pending words|CRM/i);

    const defs = (CONTENT_TEMPLATES as any)["media@v1"].authenticSections;
    const map = Object.fromEntries(defs.map((d: any) => [d.id, createElement("p", null, `[${d.component}]`)]));
    const saved = defs.map((d: any) => ({ id: d.id, type: d.type, component: d.component, name: d.name, content: { ...d.defaultContent } }));
    const order = (sections: any[]) => [...renderToStaticMarkup(createElement(ThemeSectionContainer as any, { sections, sectionMap: map, staticFallback: null })).matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
    assert.deepEqual(order(saved), defs.map((d: any) => d.component));
    // Older sites saved the reviews section as a second hero.
    assert.deepEqual(order([{ id: "media-testimonialsslider", type: "hero", component: "TestimonialsSlider", content: {} }]), ["TestimonialsSlider"]);

    const edited = { ...page, sections: [{ id: "media-faqssection", type: "faq", component: "FAQsSection", content: { title: "Ask away", subtitle: "Yes" } }], faqs: [{ id: "f", question: "Do you ship?", answer: "Yes" }] };
    const custom = wrap(createElement(MediaSite as any, { pageData: edited, companyId: "x" }), edited);
    assert.match(custom, /Ask away/);
    assert.match(custom, /Do you ship\?/);
    const slides = [{ id: "1", headline: "Premium Media &amp; Entertainment".replace("&amp;", "&"), badgeText: "Official Collection", imageUrl: "https://images.unsplash.com/photo-1441986300917-64674bd600d8" }];
    assert.doesNotMatch(wrap(createElement(HeroSection as any, { heroSlides: slides }), page), /Premium Media|Official Collection|1441986300917/);
  });
  await check("H3 the public list never carries file addresses or drafts of any kind", async () => {
    const s = await store();
    await addVideo(s, { title: "Paid", isPremium: true, price: 10, url: "https://mediabucket.s3.amazonaws.com/hidden.mp4" });
    assert.doesNotMatch(JSON.stringify(await catalogue(s)), /hidden\.mp4/);
    assert.equal((await listPublicMedia({ id: s.id }, { limit: 5 })).length, 1);
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) console.log(failures.map((f) => ` - ${f}`).join("\n"));
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
