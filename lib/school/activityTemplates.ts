/**
 * Pre-designed Activity Templates Library for Early Childhood & Lower Primary Education
 * Mount Moriah International School — Early Learning Engine
 */

export interface ActivityTemplate {
  id: string;
  name: string;
  categorySlug: 'drawing' | 'story-time' | 'puzzle-play' | 'sing-along' | 'make-friends';
  title: string;
  description: string;
  instructions: string;
  ageGroup: string;
  durationMins: number;
  points: number;
  icon: string;
  coverImage?: string;
  content: Record<string, any>;
}

export const ACTIVITY_TEMPLATES: ActivityTemplate[] = [
  {
    id: 'tpl-alphabet',
    name: 'Learn the Alphabet (Phonics & Tracing)',
    categorySlug: 'drawing',
    title: 'Letter Tracing & Phonics Fun: Letters A to Z',
    description: 'Practice tracing uppercase and lowercase letters with bright colors and phonics audio.',
    instructions: 'Trace over the dotted lines to write each letter, listen to the letter sound, and color the picture!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 15,
    points: 10,
    icon: '🔤',
    coverImage: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'alphabet-tracing',
      mode: 'tracing',
      templateChar: 'A',
      tracingOptions: ['A', 'B', 'C', 'D', 'E', '1', '2', '3'],
      prompts: [
        'Trace the letter A from top to bottom',
        'Draw an Apple next to the letter A',
        'Choose bright colors to decorate your letter',
      ],
    },
  },
  {
    id: 'tpl-animal-count',
    name: 'Count with Animals (Safari Numeracy)',
    categorySlug: 'puzzle-play',
    title: 'Safari Animal Counting & Number Match',
    description: 'Count wild savanna animals and match them to the correct numerals and number words.',
    instructions: 'Look at the group of animals, count them one by one, and tap the matching number!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 15,
    points: 15,
    icon: '🦁',
    coverImage: 'https://images.unsplash.com/photo-1534188753412-3e26d0d618d6?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'safari-count',
      type: 'word-image-match',
      pairs: [
        { id: '1', word: '1 Lion', image: '🦁', hint: 'One king of the jungle' },
        { id: '2', word: '2 Elephants', image: '🐘', hint: 'Two gentle giants' },
        { id: '3', word: '3 Monkeys', image: '🐒', hint: 'Three playful monkeys' },
        { id: '4', word: '4 Zebras', image: '🦓', hint: 'Four striped friends' },
      ],
    },
  },
  {
    id: 'tpl-colour-picture',
    name: 'Colour the Picture (Creative Art)',
    categorySlug: 'drawing',
    title: 'Color the Friendly Animals & Rainbow Garden',
    description: 'An interactive coloring page where pupils choose colors to bring lovely scenes to life.',
    instructions: 'Pick your favorite paintbrush colors and fill in the beautiful animal garden!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 20,
    points: 15,
    icon: '🖍️',
    coverImage: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'color-garden',
      mode: 'free-draw',
      templateChar: '☀️',
      prompts: [
        'Color the flowers red, yellow, and violet',
        'Color the sunny sky with bright blue and yellow',
        'Add a happy smiling animal in the garden',
      ],
    },
  },
  {
    id: 'tpl-tell-story',
    name: 'Tell a Story (Illustrated Story & Audio)',
    categorySlug: 'story-time',
    title: 'The Brave Little Explorer & The Star Mountain',
    description: 'An illustrated bedtime or classroom story with audio narration and reading comprehension questions.',
    instructions: 'Turn the pages, listen to the narrator, and discover how little Leo climbed the Star Mountain!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 20,
    points: 20,
    icon: '📖',
    coverImage: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'brave-little-explorer',
      pages: [
        {
          id: 'p-1',
          text: 'Once upon a time at Mount Moriah, a young explorer named Leo dreamed of reaching the highest Star Hill.',
          imageUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80',
        },
        {
          id: 'p-2',
          text: 'Along the path, Leo met an owl who said, "True courage comes from taking one kind step at a time."',
          imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
        },
        {
          id: 'p-3',
          text: 'When night fell, the stars shone like diamonds. Leo cheered with joy, knowing courage had led the way!',
          imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
        },
      ],
      comprehensionQuestions: [
        {
          question: 'Who gave Leo wise advice on the path?',
          options: ['A wise old owl 🦉', 'A roaring bear 🐻', 'A busy bee 🐝'],
          answer: 0,
        },
      ],
    },
  },
  {
    id: 'tpl-match-animals',
    name: 'Match the Animals (Word, Sound & Picture Matching)',
    categorySlug: 'puzzle-play',
    title: 'Animal Kingdom Picture & Word Quest',
    description: 'Match animal words to cute photos and emojis, spell the names, and discover fun animal facts.',
    instructions: 'Tap an animal name card, then tap its matching photo to make a pair!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 15,
    points: 15,
    icon: '🧩',
    coverImage: 'https://images.unsplash.com/photo-1557008075-7f2c5efa4cfd?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'animal-kingdom-match',
      type: 'word-image-match',
      pairs: [
        { id: '1', word: 'Lion', image: '🦁', hint: 'The king of the jungle' },
        { id: '2', word: 'Giraffe', image: '🦒', hint: 'Tiniest steps with a tall neck' },
        { id: '3', word: 'Elephant', image: '🐘', hint: 'Huge ears and a long trunk' },
        { id: '4', word: 'Dolphin', image: '🐬', hint: 'Loves leaping through ocean waves' },
      ],
    },
  },
  {
    id: 'tpl-good-manners',
    name: 'Good Manners & Sharing (Social Scenarios)',
    categorySlug: 'make-friends',
    title: 'Kindness Club: Sharing Toys & Making New Friends',
    description: 'Interactive social-emotional dilemmas where pupils decide how to share, include others, and show kindness.',
    instructions: 'Look at what happened in the playground, choose the kindest action, and earn your Friendship Star!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 15,
    points: 15,
    icon: '🤝',
    coverImage: 'https://images.unsplash.com/photo-1491438590914-bc09fcaaf77a?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'kindness-sharing-club',
      scenarios: [
        {
          id: 'sc-1',
          title: 'The Favorite Toy Truck',
          scenario: 'You and your classmate both want to play with the red fire truck at the same time. What can you do?',
          icon: '🚒',
          options: [
            { text: 'Take turns: you drive it for 3 minutes, then your friend drives it! 🤝', isPositive: true, feedback: 'Fantastic choice! Taking turns means everyone has fun.' },
            { text: 'Build a fire station together with blocks while the truck rushes to help! 🧱', isPositive: true, feedback: 'Brilliant teamwork! Playing together makes games twice as fun.' },
            { text: 'Grab the truck and run away to play all by yourself. 🏃', isPositive: false, feedback: 'That might make your friend feel sad. Sharing makes us all happier!' },
          ],
          reflection: 'How does your heart feel when you share with someone? (Warm & Happy! 😊)',
        },
        {
          id: 'sc-2',
          title: 'Saying Hello to a New Pupil',
          scenario: 'A new pupil just joined your class and looks a little shy sitting by the tree. What should you do?',
          icon: '👋',
          options: [
            { text: 'Smile, walk over, wave, and say "Hello! Would you like to play with us?" 🌟', isPositive: true, feedback: 'Super welcoming! You made them feel so safe and happy.' },
            { text: 'Share your favorite crayon or storybook with them. 🖍️', isPositive: true, feedback: 'Wonderful kindness! Generosity is the best way to start a friendship.' },
          ],
          reflection: 'Remember: One friendly smile can brighten someone whole day! ☀️',
        },
      ],
    },
  },
  {
    id: 'tpl-sing-together',
    name: 'Sing Together (Nursery Rhymes & Phonics)',
    categorySlug: 'sing-along',
    title: 'Twinkle Star & Phonics Rhythm Sing-Along',
    description: 'Nursery rhymes with timed animated lyrics, background melody, and rhythm participation.',
    instructions: 'Listen to the music, follow the highlighted words on the screen, and sing along at the top of your lungs!',
    ageGroup: 'EARLY_YEARS',
    durationMins: 10,
    points: 10,
    icon: '🎵',
    coverImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80',
    content: {
      slug: 'twinkle-phonics',
      mediaType: 'audio',
      audioUrl: '/audio/twinkle.mp3',
      lyrics: [
        'Twinkle, twinkle, little star,',
        'How I wonder what you are.',
        'Up above the world so high,',
        'Like a diamond in the sky.',
        'Twinkle, twinkle, little star,',
        'How I wonder what you are.',
      ],
      timedLyrics: [
        { time: 0, text: 'Twinkle, twinkle, little star,' },
        { time: 4.5, text: 'How I wonder what you are.' },
        { time: 9.0, text: 'Up above the world so high,' },
        { time: 13.5, text: 'Like a diamond in the sky.' },
        { time: 18.0, text: 'Twinkle, twinkle, little star,' },
        { time: 22.5, text: 'How I wonder what you are.' },
      ],
    },
  },
];

