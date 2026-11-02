async function benchmark(targetUrl) {
  const start = performance.now();
  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br'
      }
    });
    const ttfb = performance.now() - start;
    const text = await res.text();
    const totalTime = performance.now() - start;

    console.log(`\n========================================`);
    console.log(`BENCHMARK: ${targetUrl}`);
    console.log(`Status: ${res.status} ${res.statusText}`);
    console.log(`TTFB: ${ttfb.toFixed(1)}ms`);
    console.log(`Total Download Time: ${totalTime.toFixed(1)}ms`);
    console.log(`HTML Size: ${(text.length / 1024).toFixed(1)} KB`);
    console.log(`Content-Encoding: ${res.headers.get('content-encoding') || 'none'}`);
    console.log(`Server: ${res.headers.get('server') || 'unknown'}`);
    console.log(`Cache-Control: ${res.headers.get('cache-control') || 'none'}`);
    console.log(`X-Vercel-Cache: ${res.headers.get('x-vercel-cache') || 'N/A'}`);
    console.log(`CF-Cache-Status: ${res.headers.get('cf-cache-status') || 'N/A'}`);

    // Count embedded scripts and links
    const scripts = [...text.matchAll(/<script[^>]*src=["']([^"']+)["']/gi)];
    const css = [...text.matchAll(/<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi)];
    const images = [...text.matchAll(/<img[^>]*src=["']([^"']+)["']/gi)];
    const imagesWithoutAlt = [...text.matchAll(/<img(?![^>]*\balt=)[^>]*>/gi)];
    const h1s = [...text.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)];
    const h2s = [...text.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)];

    console.log(`External Scripts in HTML: ${scripts.length}`);
    console.log(`External CSS in HTML: ${css.length}`);
    console.log(`Images in Initial HTML: ${images.length}`);
    console.log(`Images Missing Alt: ${imagesWithoutAlt.length}`);
    console.log(`H1 Tags: ${h1s.length} -> ${h1s.map(h => h[1].replace(/<[^>]+>/g, '').trim()).join(' | ')}`);
    console.log(`H2 Tags Count: ${h2s.length}`);
  } catch (e) {
    console.error(`Error fetching ${targetUrl}:`, e.message);
  }
}

async function run() {
  await benchmark('https://salesmanpro.store');
  await benchmark('https://ghuba.shop');
  await benchmark('https://ghuba.shop/ghuba/productlist');
  await benchmark('https://trendy-nairobi-footwear.salesmanpro.store');
}

run();

