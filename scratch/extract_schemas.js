async function run() {
  const urls = [
    'https://salesmanpro.store',
    'https://ghuba.shop',
    'https://salesmanpro.store/site/trendy-nairobi-footwear'
  ];

  for (const url of urls) {
    try {
      console.log('==============================================');
      console.log('INSPECTING:', url);
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
      const html = await res.text();
      console.log('HTTP Status:', res.status);
      
      const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
      console.log('Title:', titleMatch ? titleMatch[1] : 'N/A');

      const canonicalMatch = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["']/i);
      console.log('Canonical:', canonicalMatch ? canonicalMatch[1] : 'N/A');

      const robotsMatch = html.match(/<meta[^>]*name=["']robots["'][^>]*content=["']([^"']*)["']/i);
      console.log('Meta Robots:', robotsMatch ? robotsMatch[1] : 'N/A');

      const scripts = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
      console.log('Found ' + scripts.length + ' JSON-LD scripts:');
      scripts.forEach((s, idx) => {
        try {
          const parsed = JSON.parse(s[1]);
          console.log(`Schema #${idx + 1}:`, Array.isArray(parsed) ? parsed.map(p => p['@type']) : parsed['@type']);
          if (Array.isArray(parsed)) {
            parsed.forEach(item => {
              console.log(`  -> Type: ${item['@type']}, Name: ${item.name}, URL: ${item.url}`);
            });
          } else {
            console.log(`  -> Type: ${parsed['@type']}, Name: ${parsed.name}, URL: ${parsed.url}`);
          }
        } catch (e) {
          console.log(`Schema #${idx + 1} parse error:`, e.message, s[1].slice(0, 100));
        }
      });
    } catch (e) {
      console.error('Fetch error for', url, e.message);
    }
  }
}
run();

