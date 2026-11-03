/**
 * scripts/seed-curriculum-activities.js
 * Live Seeds Mount Moriah International School with the 7 Curriculum Activities
 * Populates Drawing, Story Time, Puzzle Play, Sing-Along, and Make Friends
 * into the database with active status, published flags, and interactive payloads.
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const ACTIVITY_TEMPLATES = [
  {
    id: "tpl-alphabet",
    name: "Learn the Alphabet (Phonics & Tracing)",
    categorySlug: "drawing",
    title: "Letter Tracing & Phonics Fun: Letters A to Z",
    description: "Practice tracing uppercase and lowercase letters with bright colors and phonics audio.",
    instructions: "Trace over the dotted lines to write each letter, listen to the letter sound, and color the picture!",
    ageGroup: "EARLY_YEARS",
    ageMin: 3,
    ageMax: 6,
    durationMins: 15,
    points: 10,
    icon: "🔤",
    coverImage: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "alphabet-tracing",
      templateId: "tpl-alphabet",
      mode: "tracing",
      templateChar: "A",
      tracingOptions: ["A", "B", "C", "D", "E", "1", "2", "3"],
      coverImage: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=600&q=80",
      prompts: [
        "Trace the letter A from top to bottom",
        "Draw an Apple next to the letter A",
        "Choose bright colors to decorate your letter",
      ],
      drawing: {
        title: "Trace and Color Letter A",
        suggestedColors: ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6"],
        backgroundPrompt: "Draw an Apple and a smiling sun next to your letter A!",
      },
    },
  },
  {
    id: "tpl-animal-count",
    name: "Count with Animals (Safari Numeracy)",
    categorySlug: "puzzle-play",
    title: "Safari Animal Counting & Number Match",
    description: "Count wild savanna animals and match them to the correct numerals and number words.",
    instructions: "Look at the group of animals, count them one by one, and tap the matching number!",
    ageGroup: "EARLY_YEARS",
    ageMin: 3,
    ageMax: 6,
    durationMins: 15,
    points: 15,
    icon: "🦁",
    coverImage: "https://images.unsplash.com/photo-1534188753412-3e26d0d618d6?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "safari-count",
      templateId: "tpl-animal-count",
      type: "word-image-match",
      coverImage: "https://images.unsplash.com/photo-1534188753412-3e26d0d618d6?auto=format&fit=crop&w=600&q=80",
      pairs: [
        { id: "1", word: "1 Lion", image: "🦁", hint: "One king of the jungle" },
        { id: "2", word: "2 Elephants", image: "🐘", hint: "Two gentle giants" },
        { id: "3", word: "3 Monkeys", image: "🐒", hint: "Three playful monkeys" },
        { id: "4", word: "4 Zebras", image: "🦓", hint: "Four striped friends" },
      ],
    },
  },
  {
    id: "tpl-colour-picture",
    name: "Colour the Picture (Creative Art)",
    categorySlug: "drawing",
    title: "Color the Friendly Animals & Rainbow Garden",
    description: "An interactive coloring page where pupils choose colors to bring lovely scenes to life.",
    instructions: "Pick your favorite paintbrush colors and fill in the beautiful animal garden!",
    ageGroup: "EARLY_YEARS",
    ageMin: 3,
    ageMax: 7,
    durationMins: 20,
    points: 15,
    icon: "🖍️",
    coverImage: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "color-garden",
      templateId: "tpl-colour-picture",
      mode: "free-draw",
      templateChar: "☀️",
      coverImage: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=600&q=80",
      prompts: [
        "Color the flowers red, yellow, and violet",
        "Color the sunny sky with bright blue and yellow",
        "Add a happy smiling animal in the garden",
      ],
      drawing: {
        title: "Rainbow Animals & Flower Garden",
        suggestedColors: ["#EF4444", "#F59E0B", "#10B981", "#06B6D4", "#6366F1", "#EC4899"],
        backgroundPrompt: "Draw birds singing in the treetops and colorful flowers on the ground!",
      },
    },
  },
  {
    id: "tpl-tell-story",
    name: "Tell a Story (Illustrated Story & Audio)",
    categorySlug: "story-time",
    title: "The Brave Little Explorer & The Star Mountain",
    description: "An illustrated bedtime or classroom story with audio narration and reading comprehension questions.",
    instructions: "Turn the pages, listen to the narrator, and discover how little Leo climbed the Star Mountain!",
    ageGroup: "EARLY_YEARS",
    ageMin: 4,
    ageMax: 8,
    durationMins: 20,
    points: 20,
    icon: "📖",
    coverImage: "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "brave-little-explorer",
      templateId: "tpl-tell-story",
      coverImage: "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=600&q=80",
      pages: [
        {
          id: "p-1",
          text: "Once upon a time at Mount Moriah, a young explorer named Leo dreamed of reaching the highest Star Hill.",
          imageUrl: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80",
        },
        {
          id: "p-2",
          text: "Along the path, Leo met an owl who said, \"True courage comes from taking one kind step at a time.\"",
          imageUrl: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
        },
        {
          id: "p-3",
          text: "When night fell, the stars shone like diamonds. Leo cheered with joy, knowing courage had led the way!",
          imageUrl: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80",
        },
      ],
      comprehensionQuestions: [
        {
          question: "Who gave Leo wise advice on the path?",
          options: ["A wise old owl 🦉", "A roaring bear 🐻", "A busy bee 🐝"],
          answer: 0,
        },
      ],
    },
  },
  {
    id: "tpl-match-animals",
    name: "Match the Animals (Word, Sound & Picture Matching)",
    categorySlug: "puzzle-play",
    title: "Animal Kingdom Picture & Word Quest",
    description: "Match animal words to cute photos and emojis, spell the names, and discover fun animal facts.",
    instructions: "Tap an animal name card, then tap its matching photo to make a pair!",
    ageGroup: "EARLY_YEARS",
    ageMin: 3,
    ageMax: 7,
    durationMins: 15,
    points: 15,
    icon: "🧩",
    coverImage: "https://images.unsplash.com/photo-1557008075-7f2c5efa4cfd?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "animal-kingdom-match",
      templateId: "tpl-match-animals",
      type: "word-image-match",
      coverImage: "https://images.unsplash.com/photo-1557008075-7f2c5efa4cfd?auto=format&fit=crop&w=600&q=80",
      pairs: [
        { id: "1", word: "Lion", image: "🦁", hint: "The king of the jungle" },
        { id: "2", word: "Giraffe", image: "🦒", hint: "Tiniest steps with a tall neck" },
        { id: "3", word: "Elephant", image: "🐘", hint: "Huge ears and a long trunk" },
        { id: "4", word: "Dolphin", image: "🐬", hint: "Loves leaping through ocean waves" },
      ],
    },
  },
  {
    id: "tpl-good-manners",
    name: "Good Manners & Sharing (Social Scenarios)",
    categorySlug: "make-friends",
    title: "Kindness Club: Sharing Toys & Making New Friends",
    description: "Interactive social-emotional dilemmas where pupils decide how to share, include others, and show kindness.",
    instructions: "Look at what happened in the playground, choose the kindest action, and earn your Friendship Star!",
    ageGroup: "EARLY_YEARS",
    ageMin: 3,
    ageMax: 7,
    durationMins: 15,
    points: 15,
    icon: "🤝",
    coverImage: "https://images.unsplash.com/photo-1491438590914-bc09fcaaf77a?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "kindness-sharing-club",
      templateId: "tpl-good-manners",
      coverImage: "https://images.unsplash.com/photo-1491438590914-bc09fcaaf77a?auto=format&fit=crop&w=600&q=80",
      scenarios: [
        {
          id: "sc-1",
          title: "The Favorite Toy Truck",
          scenario: "You and your classmate both want to play with the red fire truck at the same time. What can you do?",
          icon: "🚒",
          options: [
            { text: "Take turns: you drive it for 3 minutes, then your friend drives it! 🤝", isPositive: true, feedback: "Fantastic choice! Taking turns means everyone has fun." },
            { text: "Build a fire station together with blocks while the truck rushes to help! 🧱", isPositive: true, feedback: "Brilliant teamwork! Playing together makes games twice as fun." },
            { text: "Grab the truck and run away to play all by yourself. 🏃", isPositive: false, feedback: "That might make your friend feel sad. Sharing makes us all happier!" },
          ],
          reflection: "How does your heart feel when you share with someone? (Warm & Happy! 😊)",
        },
        {
          id: "sc-2",
          title: "Saying Hello to a New Pupil",
          scenario: "A new pupil just joined your class and looks a little shy sitting by the tree. What should you do?",
          icon: "👋",
          options: [
            { text: "Smile, walk over, wave, and say \"Hello! Would you like to play with us?\" 🌟", isPositive: true, feedback: "Super welcoming! You made them feel so safe and happy." },
            { text: "Share your favorite crayon or storybook with them. 🖍️", isPositive: true, feedback: "Wonderful kindness! Generosity is the best way to start a friendship." },
          ],
          reflection: "Remember: One friendly smile can brighten someone's whole day! ☀️",
        },
      ],
    },
  },
  {
    id: "tpl-sing-together",
    name: "Sing Together (Nursery Rhymes & Phonics)",
    categorySlug: "sing-along",
    title: "Twinkle Star & Phonics Rhythm Sing-Along",
    description: "Nursery rhymes with timed animated lyrics, background melody, and rhythm participation.",
    instructions: "Listen to the music, follow the highlighted words on the screen, and sing along at the top of your lungs!",
    ageGroup: "EARLY_YEARS",
    ageMin: 2,
    ageMax: 6,
    durationMins: 10,
    points: 10,
    icon: "🎵",
    coverImage: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80",
    content: {
      slug: "twinkle-phonics",
      templateId: "tpl-sing-together",
      mediaType: "audio",
      coverImage: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80",
      audioUrl: "https://cdn.salesmanpro.store/media/schools/mount-moriah/twinkle.mp3",
      lyrics: [
        "Twinkle, twinkle, little star,",
        "How I wonder what you are.",
        "Up above the world so high,",
        "Like a diamond in the sky.",
        "Twinkle, twinkle, little star,",
        "How I wonder what you are.",
      ],
      timedLyrics: [
        { time: 0, text: "Twinkle, twinkle, little star," },
        { time: 4.5, text: "How I wonder what you are." },
        { time: 9.0, text: "Up above the world so high," },
        { time: 13.5, text: "Like a diamond in the sky." },
        { time: 18.0, text: "Twinkle, twinkle, little star," },
        { time: 22.5, text: "How I wonder what you are." },
      ],
    },
  },
];

async function seedCurriculum() {
  console.log("🌱 STARTING LIVE CURRICULUM SEEDING FOR MOUNT MORIAH...");

  // Find target schools
  const targetCompanies = await prisma.company.findMany({
    where: {
      OR: [
        { slug: "educational-online-courses" },
        { name: { contains: "Mount Moriah", mode: "insensitive" } },
      ],
    },
  });

  if (targetCompanies.length === 0) {
    const firstCompany = await prisma.company.findFirst();
    if (firstCompany) targetCompanies.push(firstCompany);
  }

  for (const company of targetCompanies) {
    console.log(`\n🏫 Seeding School: "${company.name}" (Slug: ${company.slug}, ID: ${company.id})`);

    // Ensure Creator User
    let creator = await prisma.user.findFirst({ where: { companyId: company.id } });
    if (!creator) creator = await prisma.user.findFirst();
    if (!creator) {
      console.warn("⚠️ No user found for school, skipping.");
      continue;
    }

    // Seed/Ensure all 5 Activity Types
    const standardTypes = [
      { name: "Drawing & Art", slug: "drawing", icon: "🖍️", color: "blue", ageMin: 3, ageMax: 8 },
      { name: "Story Time", slug: "story-time", icon: "📚", color: "rose", ageMin: 3, ageMax: 8 },
      { name: "Puzzle Play", slug: "puzzle-play", icon: "🧩", color: "emerald", ageMin: 3, ageMax: 8 },
      { name: "Sing-Along", slug: "sing-along", icon: "🎵", color: "amber", ageMin: 2, ageMax: 7 },
      { name: "Make Friends", slug: "make-friends", icon: "🤝", color: "purple", ageMin: 3, ageMax: 8 },
    ];

    const typeMap = {};
    for (const st of standardTypes) {
      let at = await prisma.activityType.findUnique({
        where: {
          companyId_slug: { companyId: company.id, slug: st.slug },
        },
      });
      if (!at) {
        at = await prisma.activityType.create({
          data: {
            ...st,
            company: { connect: { id: company.id } },
          },
        });
        console.log(`  ✨ Created Activity Type: ${st.name}`);
      }
      typeMap[st.slug] = at.id;
    }

    // Seed the 7 Activities
    let seededCount = 0;
    for (const tpl of ACTIVITY_TEMPLATES) {
      const typeId = typeMap[tpl.categorySlug];
      if (!typeId) continue;

      // Check if existing activity with same title or templateId exists
      const existing = await prisma.activity.findFirst({
        where: {
          companyId: company.id,
          OR: [
            { title: tpl.title },
            { instructions: tpl.instructions },
          ],
        },
      });

      if (existing) {
        // Update content to ensure it is published and active with modern schema
        await prisma.activity.update({
          where: { id: existing.id },
          data: {
            isPublished: true,
            durationMins: tpl.durationMins,
            instructions: tpl.instructions,
            content: {
              ...(typeof existing.content === "object" && existing.content ? existing.content : {}),
              ...tpl.content,
            },
          },
        });
        console.log(`  🔄 Refreshed & Published: "${tpl.title}"`);
      } else {
        await prisma.activity.create({
          data: {
            company: { connect: { id: company.id } },
            activityType: { connect: { id: typeId } },
            createdBy: { connect: { id: creator.id } },
            title: tpl.title,
            description: tpl.description,
            instructions: tpl.instructions,
            ageMin: tpl.ageMin,
            ageMax: tpl.ageMax,
            durationMins: tpl.durationMins,
            isPublished: true,
            content: tpl.content,
          },
        });
        console.log(`  ✅ Seeded New Activity: "${tpl.title}" (${tpl.categorySlug})`);
        seededCount++;
      }
    }

    console.log(`🎉 School "${company.name}" now has all 7 curriculum activities live & published!`);
  }
}

seedCurriculum()
  .catch((err) => {
    console.error("❌ Seeding failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

