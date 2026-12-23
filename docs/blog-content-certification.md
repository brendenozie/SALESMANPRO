# Blog and Content certification

Date: 2026-12-23. Branch: `feat/pos-paid-to-till`. How the system works is described in [BUSINESS_LOGIC, section 11](architecture/BUSINESS_LOGIC_AND_INTEGRATIONS.md). This report records what was checked, what was found and what is left.

## Result

**Ready for a staging trial. Before this work a store could not run a blog on it: articles published in the editor did not appear on the website.**

All 26 lifecycle checks pass against a real database, with two companies and seven roles. The same workflow was then run through the live app as an author, an editor and an owner.

## How information travels

```
READER    /site/[slug]  home, blog/listings, article, category, categories, about, contact, rss.xml
   |  comments, likes, bookmarks, enquiries, sign-ups, views
   v
API       /api/site/[slug]/blog/*   /newsletter/*   /api/admin/inquiries (POST)   /api/analytics/events
   v
RULES     lib/blog/  access (who)  lifecycle (save, move, notify)  contentService (what is public)
                     comments  newsletterService  writers
   v
DATA      Blog, BlogRevision, BlogEditorialComment, BlogAuditLog, BlogCategory, Comment, BlogReaction,
          BlogBookmark, BlogDailyMetric, NewsletterSubscriber, NewsletterCampaign, Inquiry, ContentAccess
   ^
ADMIN     /admin/[slug]  dashboard, blogs (articles, categories, comments, newsletter, analytics),
AND STAFF writers, inquiries, media-library. One set of pages; the person's role decides what they show.
```

## Inventory

**Storefront** (`app/site/[slug]/blog/`)

| Page | State now |
| --- | --- |
| Landing page (`components/site/layouts/BlogLayout/`) | Business banner, latest articles, topics, what we offer, most read, writers, podcast, contact form. Real data only; a section with nothing to show is hidden. Every heading and text is editable in the builder |
| `listings` | Search, topic, tag and author filters, paging |
| `listings/[id]` | Article, tags, related reading, likes, bookmarks, sharing, comments, newsletter, embedded products and services, paid and members-only access |
| `category/[categorySlug]`, `categories` | Topics with true counts |
| `about`, `contact` | The business's own details; messages reach Enquiries |
| `podcasts`, `podcasts/[id]` | Unchanged apart from light mode and dates |
| `products`, `cart`, `checkout`, `trackorder`, `profile` | Shared shop pages. Not part of this review |
| `rss.xml`, sitemap | Public articles and topics |

**Admin and staff** (`app/admin/[slug]/`): dashboard, `blogs`, `writers`, `inquiries`, `media-library`, `website-builder`.

**API**

| Route | Who |
| --- | --- |
| `/api/admin/post-blog`, `/api/admin/[slug]/blogs`, `/blogs/[id]`, `/ai`, `/distribute` | Staff, by role |
| `/api/admin/[slug]/blog-comments`, `blog-categories`, `blog-analytics`, `blog-embeddables`, `newsletter` | Staff, by role |
| `/api/admin/writers`, `/api/admin/writers/[id]` | `cms.*` or `staff.view` to read, `staff.*` to change |
| `/api/admin/inquiries` | POST public; the rest staff |
| `/api/site/[slug]/blog/[id]/comments`, `/engage`, `/newsletter/subscribe`, `/unsubscribe`, `/api/site/blogs` | Public |
| `/api/site/[slug]/me/blog` | Signed-in reader, own articles |
| `/api/cron/blogs/publish` | Cron secret or staff |

## Workflow

```
IDEA -> ASSIGNED -> DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED -> SCHEDULED -> PUBLISHED -> ARCHIVED
                      ^          |             |-> REVISION_REQUESTED -> SUBMITTED
                      |          `-------------|-> REJECTED -> DRAFT
                      `-- withdraw or unpublish
```

Approval is not forced. An owner, or staff whose role includes `cms.publish`, publishes directly. Someone with `cms.view` only writes and submits.

## Issues found and fixed

### P0: publishing, leaks and money

| Found | Fix |
| --- | --- |
| Published articles did not appear on the website, in search or on the home page. The public filter skipped every article without an expiry date, and the editor never sets one | One visibility rule, used everywhere |
| Any signed-in reader could download every company's articles, drafts included | Own articles, own store |
| The writers list returned every company's writers with whole account records. Creating a writer accepted any role | Company-scoped, named fields, writer roles only |
| The home page sent drafts, and writers' login codes, phones and addresses, to every visitor | Published articles and public profile fields only |
| Contact forms across the themes (about 50 components) delivered to the first admin in the database, whichever store the visitor was on | Delivered to that store's owner |
| Drafts and private articles could be read by id through the paywall route. Members-only articles were sent to everyone | Both closed |
| A paid article could be unlocked with a payment to a different store. A visitor who was not signed in could pay and get nothing | The seller comes from the article; sign-in comes first; a payment works once |
| Any dashboard user could unpublish an article. Creating an article could overwrite another by id | Every move and save is checked |
| The editor's autosave rewrote live articles every few seconds, and contributors could change approved text | Kept as a revision until someone who can publish applies it |
| Closing the editor on a live article and choosing "Save Draft" took it off the website | Saves it as it is |
| Replies and poll votes could cross between stores | Scoped to the article |

### P1: workflows

| Found | Fix |
| --- | --- |
| The blog contact page only wrote to the browser console, and the footer newsletter form always claimed success | Both store what they receive |
| The landing page contact form failed for anyone not signed in, and never said whether it worked | Sends to Enquiries and reports the outcome |
| Submitting through the editor told nobody. Approvals and rejections never reached the author | Reviewers and authors are told, with the note and a link that opens the article |
| Writers and editors could open the Blogs page, but every save was refused: all admin APIs were closed to staff | The article, writer, newsletter and enquiry APIs open to staff by permission (ADR-019). Other admin APIs are unchanged |
| A valid save could fail at random with "Malformed JSON", in any module. On Node 22 the shared API wrapper could make a request unreadable before the handler read it | The wrapper no longer does this. A forced test went from 60 failures in 60 to none |
| Rights ignored staff roles: an Editor-in-Chief could not publish, a cashier could write | Taken from the staff role |
| Writers added on the Writers page had cashier rights and no usable password. The page crashed after each save | Fixed |
| "Request changes" could not carry a note, and no one could assign an article | Notes and assignment added to the review panel |
| Every guest comment went live at once. Moderators could not reply or delete | Held for approval by default, with the rule in the store's hands |
| Newsletters had no unsubscribe link | Every email has one, and it opens a page |
| Sorting by views or likes failed. Cards and "top articles" always showed 0 | Real totals |
| Opening a second article within five minutes was not counted as a view | Counted |
| Scheduled times moved by the time-zone difference on each edit | Stored as an exact moment, shown in local time |
| Changing an article's address broke old links | The old address redirects |
| Topic and author links found nothing | Matched by name or slug |
| Searching for `(` failed, and `.*` matched everything | Typed text is matched literally |

### P2: storefront

Removed invented content: sample articles, "45K+ monthly readers", "1,200+ articles", random article counts per writer, sample podcasts, a stock phone number and address, and buttons that did nothing. Added a "What we offer" section from the store's own products and services. All blog pages follow the global light and dark theme. Dates no longer make the page rebuild itself, and articles are visible before any script runs. The dashboard shows new enquiries, comments and subscribers.

## Assessment

Scores are a judgement out of 100, based on the evidence below.

| Area | Score | Holding it back |
| --- | --- | --- |
| Public website functionality | 90 | Podcast pages only lightly reviewed |
| Content discovery and presentation | 88 | Search matches text; no ranking or typo tolerance |
| Visitor interactions | 88 | Email delivery not tried |
| Admin functionality | 86 | AI and social tools not tried |
| Staff functionality | 86 | Media library not opened as staff |
| Backend integration | 90 | Payments tested up to the provider only |
| Data synchronization | 94 | Rendered pages can lag by the cache time if Redis is down |
| Security and permissions | 88 | Reviewed for this module, not the whole platform |
| SEO | 86 | Missing pages answer 200 with `noindex`, not 404 |
| Performance | 70 | Not measured on a production build |
| Global theme consistency | 90 | Main pages checked by eye, not every state |

## Tests run

| Check | Result |
| --- | --- |
| `npm run test:blog`: public site (5), staff workflow (7), two companies (3), visitors (7), analytics, paid content and categories (3), builder (1) | 26 of 26 |
| Author to editor to published, over HTTP in the running app, with another store's editor refused | 12 of 12 |
| Guest comment, moderation and enquiry, over HTTP, with another store's owner refused | 9 of 9 |
| Staff permissions, route access, permissions by vertical | 32 of 32, 21 of 21, 9 of 9 |
| Theme ecosystem | 53 of 53 |
| Template forensic suite | 191 of 192. The failure is in the school template, which this work does not touch |
| Browser: article on a phone in dark mode, listing in both themes, landing page, editor's review panel | No sideways scroll, one main heading, no console warnings left on the admin page |

In development mode, React adds database results to the page source for debugging. This can include a paid article's text. The article component itself receives no text, and the production runtime does not contain that feature.

## Not verified

- Real delivery: email, M-Pesa, Paystack, social channels, image upload to storage, AI writing tools.
- Editing the landing page by hand in the website builder. The sections were checked by test only.
- A production build, and speed on it.
- The desktop and mobile apps. The queue in `contracts/platform-parity-manifest.json` has two entries for them.

## Outstanding

| Item | Note |
| --- | --- |
| Comments from guests now wait for approval | A change stores will notice. They can turn it off in the Comments tab |
| Other admin APIs remain closed to staff | Staff in other modules can open pages whose data then fails to load |
| Missing pages answer 200 | Caused by the shared `app/site/[slug]/loading.tsx`, for every vertical |
| Other modules may hide records without an expiry date | Same filter pattern as the article bug: benefits, packages, job cards, media |

**Later, if wanted**: ranked search, an editorial calendar, comment threads by email.
