import assert from 'assert';
import { classifyHost, normalizeHost, HUB_HOSTS, AUTH_HOSTS } from '../lib/auth/domain';
import { resolveCanonicalHost, buildCanonicalUrl, cleanHost } from '../lib/seo/canonical-builder';

console.log('===============================================================');
console.log('🚀 ENTERPRISE SEO ARCHITECTURE & ISOLATION TEST SUITE');
console.log('===============================================================');

// Test 1: Hub Hosts & Classification
console.log('⏳ Running test: Hub Hosts classification includes .store, .site, and tulivuapps...');
assert.strictEqual(classifyHost('salesmanpro.store').kind, 'hub');
assert.strictEqual(classifyHost('www.salesmanpro.store').kind, 'hub');
assert.strictEqual(classifyHost('salesmanpro.site').kind, 'hub');
assert.strictEqual(classifyHost('www.salesmanpro.site').kind, 'hub');
assert.strictEqual(classifyHost('tulivuapps.com').kind, 'hub');
assert.strictEqual(classifyHost('www.tulivuapps.com').kind, 'hub');
console.log('✅ PASSED: Hub host classification verified.');

// Test 2: Ghuba Host Classification
console.log('⏳ Running test: Ghuba Marketplace classification...');
assert.strictEqual(classifyHost('ghuba.shop').kind, 'ghuba');
assert.strictEqual(classifyHost('www.ghuba.shop').kind, 'ghuba');
console.log('✅ PASSED: Ghuba classification verified.');

// Test 3: Tenant Subdomains & Custom Domains Classification
console.log('⏳ Running test: Tenant Subdomains & Custom Domains classification...');
const storeSub = classifyHost('trendy-shoes.salesmanpro.store');
assert.strictEqual(storeSub.kind, 'store_subdomain');
assert.strictEqual(storeSub.slug, 'trendy-shoes');

const siteSub = classifyHost('electronics-hub.salesmanpro.site');
assert.strictEqual(siteSub.kind, 'store_subdomain');
assert.strictEqual(siteSub.slug, 'electronics-hub');

const customDom = classifyHost('mycustombrand.co.ke');
assert.strictEqual(customDom.kind, 'custom_domain');
assert.strictEqual(customDom.slug, 'mycustombrand.co.ke');
console.log('✅ PASSED: Subdomains (.store and .site) and custom domains correctly isolated.');

// Test 4: Canonical URL Isolation (Prevent Universal Collapse to Root)
console.log('⏳ Running test: Deterministic Canonical Isolation across Tenants...');
const tenant1Canonical = buildCanonicalUrl({
  siteType: 'TENANT_STORE',
  path: '/',
  tenant: { slug: 'trendy-shoes' },
  requestHost: 'trendy-shoes.salesmanpro.store',
});
assert.strictEqual(tenant1Canonical, 'https://trendy-shoes.salesmanpro.store');
assert.notStrictEqual(tenant1Canonical, 'https://salesmanpro.store', 'CRITICAL: Tenant canonical must NEVER collapse to salesmanpro.store!');

const tenantProductCanonical = buildCanonicalUrl({
  siteType: 'TENANT_STORE',
  path: '/products/prod_abc123',
  tenant: { slug: 'trendy-shoes' },
  requestHost: 'trendy-shoes.salesmanpro.store',
});
assert.strictEqual(tenantProductCanonical, 'https://trendy-shoes.salesmanpro.store/products/prod_abc123');

const customDomainCanonical = buildCanonicalUrl({
  siteType: 'TENANT_STORE',
  path: '/products/prod_abc123',
  tenant: { slug: 'trendy-shoes', domain: 'trendy-footwear.co.ke' },
  requestHost: 'trendy-footwear.co.ke',
});
assert.strictEqual(customDomainCanonical, 'https://trendy-footwear.co.ke/products/prod_abc123');
console.log('✅ PASSED: Canonical URLs strictly isolated to tenant identities.');

// Test 5: Ghuba Canonical URLs
console.log('⏳ Running test: Ghuba Marketplace canonical resolution...');
const ghubaHomeCanonical = buildCanonicalUrl({
  siteType: 'GHUBA',
  path: '/',
  requestHost: 'ghuba.shop',
});
assert.strictEqual(ghubaHomeCanonical, 'https://ghuba.shop');

const ghubaProductCanonical = buildCanonicalUrl({
  siteType: 'GHUBA',
  path: '/ghuba/productlist/prod_xyz',
  requestHost: 'ghuba.shop',
});
assert.strictEqual(ghubaProductCanonical, 'https://ghuba.shop/ghuba/productlist/prod_xyz');
console.log('✅ PASSED: Ghuba canonical URLs resolved correctly.');

// Test 6: Internal Route Stripping
console.log('⏳ Running test: Internal Next.js routing paths stripped from public canonical...');
const strippedCanonical = buildCanonicalUrl({
  siteType: 'TENANT_STORE',
  path: '/site/trendy-shoes/about',
  tenant: { slug: 'trendy-shoes' },
  requestHost: 'trendy-shoes.salesmanpro.store',
});
assert.strictEqual(strippedCanonical, 'https://trendy-shoes.salesmanpro.store/about');
assert(!strippedCanonical.includes('/site/'), 'Internal /site/ prefix must be stripped from canonical!');
console.log('✅ PASSED: Internal /site/ prefix stripped.');

console.log('===============================================================');
console.log('🏁 ALL SEO SUITE TESTS PASSED SUCCESSFULLY! (6/6)');
console.log('===============================================================');

