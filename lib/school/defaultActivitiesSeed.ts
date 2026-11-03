import prisma from "@/server/db/prismadb";

export const DEFAULT_ACTIVITY_TYPES = [
  {
    name: "Drawing & Art",
    slug: "drawing",
    description: "Creative drawing, painting, and visual arts",
    icon: "🎨",
    color: "#3B82F6",
    ageMin: 3,
    ageMax: 8,
    sortOrder: 1,
  },
  {
    name: "Story Time",
    slug: "story-time",
    description: "Interactive stories, comprehension, and vocabulary",
    icon: "📖",
    color: "#10B981",
    ageMin: 3,
    ageMax: 8,
    sortOrder: 2,
  },
  {
    name: "Puzzle Play",
    slug: "puzzle-play",
    description: "Logic puzzles, shapes, and spatial reasoning",
    icon: "🧩",
    color: "#F59E0B",
    ageMin: 4,
    ageMax: 9,
    sortOrder: 3,
  },
  {
    name: "Sing-Along",
    slug: "sing-along",
    description: "Educational songs, rhythm, and phonics",
    icon: "🎵",
    color: "#EC4899",
    ageMin: 3,
    ageMax: 7,
    sortOrder: 4,
  },
  {
    name: "Make Friends",
    slug: "make-friends",
    description: "Social-emotional learning, sharing, and empathy",
    icon: "🤝",
    color: "#8B5CF6",
    ageMin: 4,
    ageMax: 9,
    sortOrder: 5,
  },
];

export async function ensureDefaultActivityTypesAndActivities(companyId: string) {
  try {
    // 1. Ensure Activity Types exist
    let existingTypes = await prisma.activityType.findMany({
      where: { companyId },
    });

    if (existingTypes.length === 0) {
      for (const t of DEFAULT_ACTIVITY_TYPES) {
        try {
          await prisma.activityType.create({
            data: {
              ...t,
              companyId,
              isActive: true,
            },
          });
        } catch {}
      }
      existingTypes = await prisma.activityType.findMany({
        where: { companyId },
      });
    }

    const typeMap = new Map(existingTypes.map((t) => [t.slug, t.id]));

    // 2. Check if activities exist
    const count = await prisma.activity.count({ where: { companyId } });
    if (count > 0) return;

    // Resolve an author/user for createdBy
    let author = await prisma.user.findFirst({
      where: { companyId },
      select: { id: true },
    });
    if (!author) {
      const comp = await prisma.company.findUnique({
        where: { id: companyId },
        select: { userId: true },
      });
      if (comp?.userId) {
        author = await prisma.user.findUnique({
          where: { id: comp.userId },
          select: { id: true },
        });
      }
    }
    if (!author) {
      author = await prisma.user.findFirst({ select: { id: true } });
    }
    if (!author) {
      console.warn("[defaultActivitiesSeed] No user found to attribute activities creation.");
      return;
    }

    // 3. Seed Starter Interactive Activities
    const starterActivities = [
      // Drawing
      {
        companyId,
        activityTypeId: typeMap.get("drawing") || existingTypes[0]?.id,
        title: "Draw a Happy Sun!",
        description: "Let's draw a bright, happy sun with a big warm smile!",
        instructions: "Start with a big yellow circle, add sunny rays all around, and draw a happy smiling face!",
        ageMin: 3,
        ageMax: 7,
        durationMins: 15,
        isPublished: true,
        content: {
          slug: "happy-sun",
          prompts: ["Draw a big circle", "Add warm sunny rays", "Give the sun a big happy smile!"],
        },
      },
      {
        companyId,
        activityTypeId: typeMap.get("drawing") || existingTypes[0]?.id,
        title: "Draw a Colorful Rainbow!",
        description: "Red, orange, yellow, green, blue, indigo, violet arcs across the sky!",
        instructions: "Draw big curved stripes from left to right using your favorite rainbow colors!",
        ageMin: 4,
        ageMax: 8,
        durationMins: 20,
        isPublished: true,
        content: {
          slug: "rainbow",
          prompts: ["Red arch", "Yellow arch", "Green arch", "Blue arch"],
        },
      },
      // Story Time
      {
        companyId,
        activityTypeId: typeMap.get("story-time") || existingTypes[1]?.id,
        title: "The Little Bear Who Lost His Roar",
        description: "Join Barnaby the little bear on a forest adventure to find his lost roar!",
        instructions: "Read along or listen as Barnaby searches the deep forest for his courage.",
        ageMin: 3,
        ageMax: 8,
        durationMins: 15,
        isPublished: true,
        content: {
          slug: "the-little-bear",
          pages: [
            {
              text: "Once upon a time, in a big green forest, lived a little bear named Barnaby. But Barnaby had a secret...",
              imageUrl: "https://placehold.co/800x600/FFD700/000000?text=Bear+Page+1",
            },
            {
              text: "He had lost his ROAR! All the other bears roared loudly, but Barnaby's roar was just a tiny squeak.",
              imageUrl: "https://placehold.co/800x600/FFA07A/000000?text=Bear+Page+2",
            },
            {
              text: "He asked his friend, the wise old owl, 'How can I find my roar?' The owl hooted, 'Look inside, brave Barnaby!'",
              imageUrl: "https://placehold.co/800x600/98FB98/000000?text=Bear+Page+3",
            },
            {
              text: "And with a deep breath and a brave heart, Barnaby found his BIGGEST, happiest roar yet!",
              imageUrl: "https://placehold.co/800x600/ADD8E6/000000?text=Bear+Page+4",
            },
          ],
        },
      },
      // Puzzle Play
      {
        companyId,
        activityTypeId: typeMap.get("puzzle-play") || existingTypes[2]?.id,
        title: "Animal Word & Picture Match",
        description: "Match the animal words and letters to the right safari pictures!",
        instructions: "Tap the word and then tap the matching animal picture!",
        ageMin: 4,
        ageMax: 8,
        durationMins: 15,
        isPublished: true,
        content: {
          slug: "shape-match",
          type: "word-image-match",
          pairs: [
            { id: "1", word: "Lion", image: "🦁" },
            { id: "2", word: "Elephant", image: "🐘" },
            { id: "3", word: "Monkey", image: "🐒" },
            { id: "4", word: "Zebra", image: "🦓" },
          ],
        },
      },
      // Sing-Along
      {
        companyId,
        activityTypeId: typeMap.get("sing-along") || existingTypes[3]?.id,
        title: "Twinkle, Twinkle Little Star",
        description: "Sing together with animated rhythm notes and nursery rhymes!",
        instructions: "Listen to the melody, sing each verse, and clap to the beat!",
        ageMin: 3,
        ageMax: 7,
        durationMins: 10,
        isPublished: true,
        content: {
          slug: "twinkle-twinkle",
          lyrics: [
            "Twinkle, twinkle, little star,",
            "How I wonder what you are.",
            "Up above the world so high,",
            "Like a diamond in the sky.",
            "Twinkle, twinkle, little star,",
            "How I wonder what you are.",
          ],
        },
      },
      // Make Friends
      {
        companyId,
        activityTypeId: typeMap.get("make-friends") || existingTypes[4]?.id,
        title: "Learning About Sharing",
        description: "Interactive social-emotional story and discussion about kindness with friends.",
        instructions: "Explore what to do when friends want to play with the same toy together.",
        ageMin: 4,
        ageMax: 9,
        durationMins: 15,
        isPublished: true,
        content: {
          slug: "learn-sharing",
          scenario: "Two friends want to build a tower with the same blocks. What can they do?",
          options: ["Take turns placing blocks", "Build two smaller towers together", "Ask teacher to help"],
        },
      },
    ];

    for (const act of starterActivities) {
      if (act.activityTypeId) {
        try {
          const { companyId: cId, activityTypeId: aId, ...rest } = act;
          await prisma.activity.create({
            data: {
              ...rest,
              company: { connect: { id: cId } },
              activityType: { connect: { id: aId } },
              createdBy: { connect: { id: author.id } },
            },
          });
        } catch (e) {
          console.warn("[defaultActivitiesSeed] Skipped seeding activity:", act.title, e);
        }
      }
    }
  } catch (err) {
    console.warn("[defaultActivitiesSeed] Seeding error:", err);
  }
}
