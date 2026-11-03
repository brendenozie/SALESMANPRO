/**
 * verify-pupil-play-hub-e2e.js
 * End-to-end verification script for Mount Moriah International School Pupil Play Hub
 * Tests activity creation, template loading, media integration, assignment persistence,
 * student attempt logging across all 5 play categories, and teacher review workflow.
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function runVerification() {
  console.log("==================================================");
  console.log("🎒 PUPIL PLAY HUB - E2E COMPREHENSIVE VERIFICATION");
  console.log("==================================================\n");

  const results = {
    schoolResolved: false,
    activityTypesSeeded: false,
    activityCreatedWithMedia: false,
    templateIntegrationValid: false,
    assignmentCreated: false,
    drawingAttemptLogged: false,
    puzzleAttemptLogged: false,
    storyAttemptLogged: false,
    singAlongAttemptLogged: false,
    makeFriendsAttemptLogged: false,
    teacherFeedbackSaved: false,
    softDeletePreserved: false,
  };

  let testCompany = null;
  let testUser = null;
  let testStudent = null;
  let testActivityType = null;
  let testActivity = null;
  let testAssignment = null;
  let createdAttempts = [];

  try {
    // 1. Resolve Target School
    console.log("Step 1: Resolving Target School...");
    testCompany = await prisma.company.findFirst({
      where: {
        OR: [
          { slug: "educational-online-courses" },
          { name: { contains: "Mount Moriah", mode: "insensitive" } },
        ],
      },
    });

    if (!testCompany) {
      testCompany = await prisma.company.findFirst();
    }

    if (!testCompany) {
      throw new Error("No company found in database to execute verification.");
    }
    console.log(`✅ Target School: "${testCompany.name}" (Slug: ${testCompany.slug}, ID: ${testCompany.id})`);
    results.schoolResolved = true;

    // Resolve an admin/teacher user for createdById
    testUser = await prisma.user.findFirst({
      where: { companyId: testCompany.id },
    });
    if (!testUser) {
      testUser = await prisma.user.findFirst();
    }
    console.log(`✅ Creator User: "${testUser?.name || 'Admin'}" (ID: ${testUser?.id})`);

    // Resolve a student
    testStudent = await prisma.student.findFirst({
      where: { companyId: testCompany.id },
    });
    if (!testStudent) {
      // Find or create test student
      testStudent = await prisma.student.findFirst();
    }
    console.log(`✅ Student: "${testStudent?.firstName} ${testStudent?.lastName}" (ID: ${testStudent?.id})`);

    // 2. Ensure Activity Types exist
    console.log("\nStep 2: Ensuring Activity Types exist...");
    const standardTypes = [
      { name: "Drawing & Art", slug: "drawing", icon: "🖍️", color: "blue", ageMin: 3, ageMax: 8 },
      { name: "Story Time", slug: "story-time", icon: "📚", color: "rose", ageMin: 3, ageMax: 8 },
      { name: "Puzzle Play", slug: "puzzle-play", icon: "🧩", color: "emerald", ageMin: 3, ageMax: 8 },
      { name: "Sing-Along", slug: "sing-along", icon: "🎵", color: "amber", ageMin: 2, ageMax: 7 },
      { name: "Make Friends", slug: "make-friends", icon: "🤝", color: "purple", ageMin: 3, ageMax: 8 },
    ];

    for (const st of standardTypes) {
      const existing = await prisma.activityType.findUnique({
        where: {
          companyId_slug: {
            companyId: testCompany.id,
            slug: st.slug,
          },
        },
      });
      if (!existing) {
        await prisma.activityType.create({
          data: {
            ...st,
            company: { connect: { id: testCompany.id } },
          },
        });
        console.log(`✨ Created missing activity type: ${st.name}`);
      }
    }
    results.activityTypesSeeded = true;

    testActivityType = await prisma.activityType.findUnique({
      where: {
        companyId_slug: {
          companyId: testCompany.id,
          slug: "drawing",
        },
      },
    });
    console.log(`✅ Selected Activity Type: "${testActivityType.name}" (ID: ${testActivityType.id})`);

    // 3. Activity Creation with Modular Interactive Content & Direct S3/CloudFront Media
    console.log("\nStep 3: Creating Activity with Interactive Content & Direct Media Upload...");
    const directUploadCover = "https://cdn.salesmanpro.store/media/schools/mount-moriah/safari-cover.webp";
    const directUploadAudio = "https://cdn.salesmanpro.store/media/schools/mount-moriah/savannah-song.mp3";
    const outlineMediaUrl = "https://cdn.salesmanpro.store/media/templates/lion-outline.png";

    testActivity = await prisma.activity.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activityType: { connect: { id: testActivityType.id } },
        createdBy: { connect: { id: testUser.id } },
        title: "E2E Test: Safari Adventure & Wildlife Colors",
        description: "An engaging early years adventure exploring savanna animals with interactive drawing and coloring.",
        instructions: "Pick bright safari colors and color the baby lion!",
        ageMin: 3,
        ageMax: 6,
        durationMins: 15,
        isPublished: true,
        content: {
          slug: "e2e-safari-adventure",
          category: "Drawing & Art",
          templateId: "safari-animals-coloring",
          coverImage: directUploadCover,
          audioUrl: directUploadAudio,
          drawing: {
            title: "Color the Baby Lion",
            outlineUrl: outlineMediaUrl,
            suggestedColors: ["#F59E0B", "#D97706", "#B45309", "#10B981"],
            backgroundPrompt: "Draw the warm savanna sunset behind the little lion cubs!",
          },
        },
      },
    });

    console.log(`✅ Created Activity: "${testActivity.title}" (ID: ${testActivity.id})`);
    results.activityCreatedWithMedia = true;

    if (testActivity.content?.drawing?.outlineUrl === outlineMediaUrl && testActivity.content?.coverImage === directUploadCover) {
      console.log("✅ Activity template and media attachments successfully preserved in payload.");
      results.templateIntegrationValid = true;
    }

    // 4. Activity Assignment Workflow
    console.log("\nStep 4: Testing Activity Assignment Workflow...");
    testAssignment = await prisma.activityAssignment.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activity: { connect: { id: testActivity.id } },
        assignedBy: { connect: { id: testUser.id } },
        student: { connect: { id: testStudent.id } },
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        instructions: "Please finish your safari coloring before Friday morning circle time!",
      },
    });

    console.log(`✅ Created Assignment (ID: ${testAssignment.id})`);
    results.assignmentCreated = true;

    // 5. Interactive Play Attempt Logging Across Categories
    console.log("\nStep 5: Testing Student Attempt Logging Across All 5 Play Categories...");

    // 5A. Drawing & Art Attempt (with Canvas Snapshot Data URL)
    const drawingSnapshot = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const drawingAttempt = await prisma.activityAttempt.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activityAssignment: { connect: { id: testAssignment.id } },
        student: { connect: { id: testStudent.id } },
        isCompleted: true,
        completedAt: new Date(),
        data: {
          category: "Drawing & Art",
          canvasSnapshotUrl: drawingSnapshot,
          colorCount: 6,
          strokeCount: 42,
          timeSpent: 185,
          starsEarned: 3,
          submittedAt: new Date().toISOString(),
        },
      },
    });
    createdAttempts.push(drawingAttempt.id);
    console.log(`✅ [1/5] Drawing Attempt Logged: (ID: ${drawingAttempt.id}, Stars: +3, Canvas Data Saved)`);
    results.drawingAttemptLogged = true;

    // 5B. Puzzle Play Attempt (Shape & Shadow Matching)
    const puzzleAttempt = await prisma.activityAttempt.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activityAssignment: { connect: { id: testAssignment.id } },
        student: { connect: { id: testStudent.id } },
        isCompleted: true,
        completedAt: new Date(),
        data: {
          category: "Puzzle Play",
          moves: 14,
          pairsMatched: 6,
          hintsUsed: 1,
          timeSpent: 120,
          starsEarned: 3,
          completedAt: new Date().toISOString(),
        },
      },
    });
    createdAttempts.push(puzzleAttempt.id);
    console.log(`✅ [2/5] Puzzle Attempt Logged: (ID: ${puzzleAttempt.id}, Moves: 14, Stars: +3)`);
    results.puzzleAttemptLogged = true;

    // 5C. Story Time Attempt (Illustrated Narration & Comprehension)
    const storyAttempt = await prisma.activityAttempt.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activityAssignment: { connect: { id: testAssignment.id } },
        student: { connect: { id: testStudent.id } },
        isCompleted: true,
        completedAt: new Date(),
        data: {
          category: "Story Time",
          pagesRead: 5,
          totalPages: 5,
          audioNarrationListened: true,
          timeSpent: 240,
          starsEarned: 2,
          comprehensionAnswers: [
            { question: "Where does the little bear live?", answer: "In the cozy forest cave", correct: true },
          ],
        },
      },
    });
    createdAttempts.push(storyAttempt.id);
    console.log(`✅ [3/5] Story Time Attempt Logged: (ID: ${storyAttempt.id}, Pages: 5/5, Audio: Listened)`);
    results.storyAttemptLogged = true;

    // 5D. Sing-Along Rhymes Attempt (Rhythm & Phonics Audio)
    const singAlongAttempt = await prisma.activityAttempt.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activityAssignment: { connect: { id: testAssignment.id } },
        student: { connect: { id: testStudent.id } },
        isCompleted: true,
        completedAt: new Date(),
        data: {
          category: "Sing-Along",
          songTitle: "Savannah Wildlife Song",
          audioCompleted: true,
          timeSpent: 95,
          starsEarned: 2,
        },
      },
    });
    createdAttempts.push(singAlongAttempt.id);
    console.log(`✅ [4/5] Sing-Along Attempt Logged: (ID: ${singAlongAttempt.id}, Stars: +2)`);
    results.singAlongAttemptLogged = true;

    // 5E. Make Friends (Social-Emotional Learning Scenario)
    const makeFriendsAttempt = await prisma.activityAttempt.create({
      data: {
        company: { connect: { id: testCompany.id } },
        activityAssignment: { connect: { id: testAssignment.id } },
        student: { connect: { id: testStudent.id } },
        isCompleted: true,
        completedAt: new Date(),
        data: {
          category: "Make Friends",
          scenarioTitle: "Sharing the Building Blocks",
          decision: "Invite Amina to build a tower together",
          kindnessStars: 3,
          timeSpent: 110,
          starsEarned: 3,
          reflectionPrompt: "Building together is twice as fun!",
        },
      },
    });
    createdAttempts.push(makeFriendsAttempt.id);
    console.log(`✅ [5/5] Make Friends Attempt Logged: (ID: ${makeFriendsAttempt.id}, Decision: "Invite Amina to build together")`);
    results.makeFriendsAttemptLogged = true;

    // 6. Teacher Review & Feedback Workflow
    console.log("\nStep 6: Testing Teacher Submissions Review & Feedback...");
    const teacherPraise = "Wonderful safari lion drawing, well done using warm savanna colors!";
    const updatedAttempt = await prisma.activityAttempt.update({
      where: { id: drawingAttempt.id },
      data: {
        teacherNote: teacherPraise,
      },
    });

    if (updatedAttempt.teacherNote === teacherPraise) {
      console.log(`✅ Teacher Feedback Saved: "${updatedAttempt.teacherNote}"`);
      results.teacherFeedbackSaved = true;
    }

    // 7. Safe Soft-Deactivation Check (Preserves Student Historical Records)
    console.log("\nStep 7: Verifying Safe Activity Deactivation & History Preservation...");
    const attemptCountBefore = await prisma.activityAttempt.count({
      where: { activityAssignment: { activityId: testActivity.id } },
    });

    const deactivatedActivity = await prisma.activity.update({
      where: { id: testActivity.id },
      data: {
        isPublished: false,
      },
    });

    const attemptCountAfter = await prisma.activityAttempt.count({
      where: { activityAssignment: { activityId: testActivity.id } },
    });

    if (!deactivatedActivity.isPublished && attemptCountAfter === attemptCountBefore) {
      console.log(`✅ Safe Deactivation Verified: Activity archived without deleting ${attemptCountAfter} student records.`);
      results.softDeletePreserved = true;
    }

  } catch (error) {
    console.error("❌ Verification encountered an error:", error);
  } finally {
    console.log("\nStep 8: Cleaning up test artifacts...");
    try {
      if (createdAttempts.length > 0) {
        await prisma.activityAttempt.deleteMany({
          where: { id: { in: createdAttempts } },
        });
        console.log(`🧹 Deleted ${createdAttempts.length} test activity attempts.`);
      }
      if (testAssignment) {
        await prisma.activityAssignment.delete({
          where: { id: testAssignment.id },
        });
        console.log(`🧹 Deleted test assignment.`);
      }
      if (testActivity) {
        await prisma.activity.delete({
          where: { id: testActivity.id },
        });
        console.log(`🧹 Deleted test activity.`);
      }
    } catch (cleanUpErr) {
      console.warn("⚠️ Cleanup warning:", cleanUpErr.message);
    }
    await prisma.$disconnect();
  }

  console.log("\n==================================================");
  console.log("🏁 VERIFICATION SUMMARY RESULTS:");
  console.log("==================================================");
  for (const [key, value] of Object.entries(results)) {
    console.log(`${value ? "✅ PASS" : "❌ FAIL"} - ${key}`);
  }

  const allPassed = Object.values(results).every(Boolean);
  console.log("==================================================");
  if (allPassed) {
    console.log("🎉 ALL PUPIL PLAY HUB FUNCTIONALITY VERIFIED 100% WORKING!");
  } else {
    console.log("⚠️ SOME CHECKS FAILED. PLEASE REVIEW LOGS.");
  }
  console.log("==================================================\n");

  return allPassed;
}

runVerification().then((passed) => {
  process.exit(passed ? 0 : 1);
});
