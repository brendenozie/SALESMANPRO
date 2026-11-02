async function run() {
  const urls = [
    'https://trendy-nairobi-footwear.salesmanpro.store',
    'https://trendy-nairobi-footwear.salesmanpro.store/robots.txt',
    'https://trendy-nairobi-footwear.salesmanpro.store/sitemap.xml',
  ];

  for (const url of urls) {
    try {
      console.log('==============================================');
      console.log('INSPECTING:', url);
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
      console.log('HTTP Status:', res.status);
      const text = await res.text();
      if (url.endsWith('.txt') || url.endsWith('.xml')) {
        console.log(text.slice(0, 400));
        continue;
      }
      
      const titleMatch = text.match(/<title>([^<]*)<\/title>/i);
      console.log('Title:', titleMatch ? titleMatch[1] : 'N/A');

      const canonicalMatch = text.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["']/i);
      console.log('Canonical:', canonicalMatch ? canonicalMatch[1] : 'N/A');

      const robotsMatch = text.match(/<meta[^>]*name=["']robots["'][^>]*content=["']([^"']*)["']/i);
      console.log('Meta Robots:', robotsMatch ? robotsMatch[1] : 'N/A');

      const scripts = [...text.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
      console.log('Found ' + scripts.length + ' JSON-LD scripts');
    } catch (e) {
      console.error('Fetch error for', url, e.message);
    }
  }
}
run();

