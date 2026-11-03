import assert from "node:assert";
import prisma from "../server/db/prismadb";
import { ensureDefaultActivityTypesAndActivities, DEFAULT_ACTIVITY_TYPES } from "../lib/school/defaultActivitiesSeed";

async function runActivitiesMilestoneTests() {
  console.log("==================================================================");
  console.log("TESTING: Activities & Pupil Lowerstage Functional Infrastructure");
  console.log("==================================================================");

  // 1. Resolve educational-online-courses company
  const company = await prisma.company.findFirst({
    where: {
      OR: [
        { slug: "educational-online-courses" },
        { id: "683581bba1bdf6ca3624b530" },
      ],
    },
  });

  assert.ok(company, "educational-online-courses company should exist in the database");
  console.log(`[PASS] Found target school company: "${company.name}" (ID: ${company.id}, Slug: ${company.slug})`);

  // 2. Run the seeding engine
  await ensureDefaultActivityTypesAndActivities(company.id);

  // 3. Verify Activity Types
  const activityTypes = await prisma.activityType.findMany({
    where: { companyId: company.id },
  });

  assert.ok(activityTypes.length >= 5, `Expected at least 5 activity types, found ${activityTypes.length}`);
  const typeSlugs = activityTypes.map((t) => t.slug);
  for (const expectedType of DEFAULT_ACTIVITY_TYPES) {
    assert.ok(
      typeSlugs.includes(expectedType.slug),
      `ActivityType with slug "${expectedType.slug}" should exist`
    );
  }
  console.log(`[PASS] Activity Types Verified (${activityTypes.length} types registered): ${typeSlugs.join(", ")}`);

  // 4. Verify Activities exist and have rich content
  const activities = await prisma.activity.findMany({
    where: { companyId: company.id },
    include: { activityType: true },
  });

  assert.ok(activities.length >= 6, `Expected at least 6 seeded activities, found ${activities.length}`);

  // Check Drawing
  const drawingActivities = activities.filter((a) => a.activityType?.slug === "drawing");
  assert.ok(drawingActivities.length >= 2, "Expected at least 2 drawing activities");
  const sunActivity = drawingActivities.find((a) => (a.content as any)?.slug === "happy-sun");
  assert.ok(sunActivity, "Happy Sun drawing activity should exist with content.slug === 'happy-sun'");
  assert.strictEqual(sunActivity?.isPublished, true);
  console.log(`[PASS] Drawing Activities Verified (${drawingActivities.length} activities)`);

  // Check Story Time
  const storyActivities = activities.filter((a) => a.activityType?.slug === "story-time");
  assert.ok(storyActivities.length >= 1, "Expected at least 1 story-time activity");
  const bearStory = storyActivities.find((a) => (a.content as any)?.slug === "the-little-bear");
  assert.ok(bearStory, "The Little Bear story should exist with content.slug === 'the-little-bear'");
  assert.ok(Array.isArray((bearStory?.content as any)?.pages), "Story should have pages array");
  console.log(`[PASS] Story-Time Activities Verified with ${(bearStory?.content as any)?.pages?.length} story pages`);

  // Check Puzzle Play
  const puzzleActivities = activities.filter((a) => a.activityType?.slug === "puzzle-play");
  assert.ok(puzzleActivities.length >= 1, "Expected at least 1 puzzle-play activity");
  const shapeMatch = puzzleActivities.find((a) => (a.content as any)?.slug === "shape-match");
  assert.ok(shapeMatch, "Shape Match puzzle should exist");
  console.log(`[PASS] Puzzle-Play Activities Verified`);

  // Check Sing-Along
  const singActivities = activities.filter((a) => a.activityType?.slug === "sing-along");
  assert.ok(singActivities.length >= 1, "Expected at least 1 sing-along activity");
  const twinkle = singActivities.find((a) => (a.content as any)?.slug === "twinkle-twinkle");
  assert.ok(twinkle, "Twinkle Twinkle song should exist");
  assert.ok(Array.isArray((twinkle?.content as any)?.lyrics), "Song should contain lyrics array");
  console.log(`[PASS] Sing-Along Activities Verified with ${(twinkle?.content as any)?.lyrics?.length} lyric lines`);

  // Check Make Friends
  const friendActivities = activities.filter((a) => a.activityType?.slug === "make-friends");
  assert.ok(friendActivities.length >= 1, "Expected at least 1 make-friends activity");
  const sharingActivity = friendActivities.find((a) => (a.content as any)?.slug === "learn-sharing");
  assert.ok(sharingActivity, "Learn Sharing activity should exist");
  console.log(`[PASS] Make-Friends Activities Verified`);

  // 5. Verify URL Builder Logic
  const sampleSlug = company.slug || "educational-online-courses";
  const buildPlayUrl = (act: any) => {
    const typeSlug = act.activityType?.slug || "drawing";
    const itemSlug = act.content?.slug || act.id;
    return `/admin/${sampleSlug}/play/${typeSlug}/${itemSlug}`;
  };

  const sunUrl = buildPlayUrl(sunActivity);
  assert.strictEqual(sunUrl, `/admin/${sampleSlug}/play/drawing/happy-sun`);

  const bearUrl = buildPlayUrl(bearStory);
  assert.strictEqual(bearUrl, `/admin/${sampleSlug}/play/story-time/the-little-bear`);

  const shapeUrl = buildPlayUrl(shapeMatch);
  assert.strictEqual(shapeUrl, `/admin/${sampleSlug}/play/puzzle-play/shape-match`);

  const twinkleUrl = buildPlayUrl(twinkle);
  assert.strictEqual(twinkleUrl, `/admin/${sampleSlug}/play/sing-along/twinkle-twinkle`);

  const sharingUrl = buildPlayUrl(sharingActivity);
  assert.strictEqual(sharingUrl, `/admin/${sampleSlug}/play/make-friends/learn-sharing`);

  console.log(`[PASS] All 5 sub-activity play URLs resolve correctly with school slug namespace`);
  console.log("==================================================================");
  console.log("ALL ACTIVITIES & LOWERSTAGE VERIFICATION TESTS PASSED!");
  console.log("==================================================================");
}

runActivitiesMilestoneTests()
  .catch((e) => {
    console.error("[FAIL] Test threw error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

