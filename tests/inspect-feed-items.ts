import { getGhubaFeed } from "@/lib/ghuba-feed-service";

async function main() {
  const feed = await getGhubaFeed({ limit: 12 });
  console.log("Total feed items:", feed.items.length);
  feed.items.forEach((it, i) => {
    console.log(`[${i}] ${it.title}`);
    console.log(`    type: ${it.type} | primaryType: ${it.media.primaryType}`);
    console.log(`    videos: ${JSON.stringify(it.media.videos)}`);
    console.log(`    poster: ${it.media.poster}`);
    console.log(`    thumbnail: ${it.media.thumbnail}`);
    if (it.media.videoDetails && it.media.videoDetails.length > 0) {
      console.log(`    videoDetails: ${JSON.stringify(it.media.videoDetails)}`);
    }
  });
  process.exit(0);
}

main().catch(err => {
  console.error("Error running test:", err);
  process.exit(1);
});

