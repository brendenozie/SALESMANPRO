import { resolveProductMedia } from "../lib/product-media-resolver";
import { resolveFeedMedia, calculateFeedScore } from "../lib/ghuba-feed-service";

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

async function runTests() {
  console.log("==================================================================");
  console.log("        GHUBA REELS & VIDEO RESOLUTION VERIFICATION TESTS         ");
  console.log("==================================================================");

  // Test 1: Fallback from product.product.videos when listing.videos is empty
  console.log("\n1. Testing Product Media Resolver fallback...");
  const listingWithoutDirectVideos = {
    id: "listing-123",
    name: "Nike Air Max Reel Demo",
    videos: [],
    images: ["https://example.com/shoe.jpg"],
    product: {
      id: "prod-456",
      videos: ["https://example.com/nike-reel.mp4"],
      images: ["https://example.com/shoe.jpg"],
    },
  };
  const resolved = resolveProductMedia(listingWithoutDirectVideos);
  assert(resolved.hasVideo === true, "Must have resolved hasVideo = true from product.product.videos");
  assert(resolved.primaryType === "VIDEO", "Primary media type should be VIDEO");
  assert(resolved.gallery[0]?.type === "VIDEO", "First gallery item must be VIDEO");
  assert(resolved.gallery[0]?.url === "https://example.com/nike-reel.mp4", "Video URL must match");
  console.log("  ✓ Successfully resolved video from product.product.videos fallback");

  // Test 2: Video without images uses fallback poster
  console.log("\n2. Testing Video-Only Media Resolution...");
  const videoOnlyListing = {
    id: "listing-vid-only",
    name: "Video Only Product",
    videos: ["https://example.com/showcase.mp4"],
    images: [],
  };
  const resolvedVidOnly = resolveProductMedia(videoOnlyListing);
  assert(resolvedVidOnly.hasVideo === true, "hasVideo must be true");
  assert(resolvedVidOnly.gallery[0]?.type === "VIDEO", "First gallery item must be VIDEO");
  assert(Boolean(resolvedVidOnly.posterUrl), "Must have guaranteed poster frame");
  console.log("  ✓ Video-only listing receives valid guaranteed poster and gallery");

  // Test 3: Feed Media Resolution
  console.log("\n3. Testing Feed Media Resolution Priority...");
  const feedMedia = resolveFeedMedia(["https://example.com/reel.mp4"], ["https://example.com/poster.jpg"]);
  assert(feedMedia.primaryType === "VIDEO", "Feed primary type must be VIDEO");
  assert(feedMedia.videos.length === 1, "Must contain 1 video");
  assert(feedMedia.poster === "https://example.com/poster.jpg", "Poster must match image poster");
  console.log("  ✓ Feed media correctly identified primaryType = VIDEO");

  // Test 4: Calculate Feed Score Boost for Videos
  console.log("\n4. Testing Feed Scoring Boost for Video Content...");
  const textListing = { createdAt: new Date().toISOString(), videos: [], images: [] };
  const videoListing = { createdAt: new Date().toISOString(), videos: ["https://example.com/reel.mp4"], images: [] };
  const textScore = calculateFeedScore(textListing, 0, 0, 0);
  const videoScore = calculateFeedScore(videoListing, 0, 0, 0);
  assert(videoScore >= textScore + 35, "Video listing must receive at least 35 score boost");
  console.log(`  ✓ Video score (${videoScore}) is significantly boosted over non-video (${textScore})`);

  console.log("\n==================================================================");
  console.log("TEST RESULTS: All video & reel resolution tests passed successfully!");
  console.log("==================================================================");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

