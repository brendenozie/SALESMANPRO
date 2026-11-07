const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const targets = [
  { slug: 'service-provider', category: 'Service Provider', name: 'Service Provider Pro' },
  { slug: 'blog-content', category: 'Blog & Content', name: 'Blog & Content Hub' },
  { slug: 'educational-online-courses', category: 'Educational & Online Courses', name: 'Mount Moriah International School' },
  { slug: 'nonprofit-community', category: 'Nonprofit & Community', name: 'Nonprofit Community Network' },
  { slug: 'restaurant-food-delivery', category: 'Restaurant & Food Delivery', name: 'Savannah Bistro & Delivery' },
  { slug: 'event-ticketing', category: 'Event & Ticketing', name: 'Apex Event Ticketing' },
  { slug: 'real-estate', category: 'Real Estate', name: 'Prime Real Estate Group' },
  { slug: 'healthcare-clinics', category: 'Healthcare & Clinics', name: 'Apex Health Clinic' },
  { slug: 'media-entertainment', category: 'Media & Entertainment', name: 'Solaris Media & Entertainment' },
  { slug: 'finance-legal', category: 'Finance & Legal', name: 'Sterling Finance & Legal Advisory' },
  { slug: 'automotive', category: 'Automotive', name: 'Apex Automotive Dealership' },
  { slug: 'travel-tourism', category: 'Travel & Tourism', name: 'Savannah Safari & Travel' },
  { slug: 'fitness-wellness', category: 'Fitness & Wellness', name: 'Titan Fitness & Wellness' },
  { slug: 'booking', category: 'Booking & Appointments', name: 'Master Booking Hub' },
  { slug: 'portfolio-personal-branding', category: 'Portfolio & Personal Branding', name: 'Elena Vance Creative Portfolio' },
  { slug: 'security-services', category: 'Security Services', name: 'Vanguard Security Services' },
  { slug: 'logistics', category: 'Logistics', name: 'TransGlobal Freight & Logistics' },
  { slug: 'barbershop', category: 'Barbershop', name: 'Crown & Blade Artisan Barbershop' },
  { slug: 'property-management', category: 'Property Management', name: 'Haven Property Management Group' },
  { slug: 'drycleaning', category: 'Drycleaning', name: 'Pristine Garment Care & Dry Cleaning' },
  { slug: 'aurum-precious-metals-limitedl', category: 'Company Portfolio', name: 'Aurum Precious Metals Limited' },
  { slug: 'automotive-2', category: 'Automotive', name: 'Vanguard Multi-Brand Dealership' },
  { slug: 'executive-coach', category: 'Consultant & Coach', name: 'Flourish Leadership Executive Coaching' },
  { slug: 'public-speaking', category: 'Public Speaking', name: 'Flourish Keynote & Public Speaking' },
  { slug: 'consultant-coach', category: 'Consultant & Coach', name: 'Flourish Strategic Consulting' },
  { slug: 'delivery-logistics', category: 'Delivery & Logistics', name: 'SwiftDispatch Last-Mile Logistics' },
  { slug: 'automotive-store', category: 'Automotive Store', name: 'Apex Auto Parts & Motor Store' }
];

async function checkAll() {
  console.log('=== AUDITING 27 VERTICAL SLUGS IN DATABASE ===\n');
  const existing = await prisma.company.findMany({
    select: { id: true, slug: true, name: true, category: true, variant: true }
  });

  const slugMap = new Map();
  existing.forEach(c => slugMap.set(c.slug, c));

  for (const t of targets) {
    const found = slugMap.get(t.slug);
    if (found) {
      console.log(`[EXISTS] slug="${t.slug.padEnd(30)}" -> id=${found.id} | name="${found.name}" | category="${found.category}" | variant="${found.variant}"`);
    } else {
      console.log(`[MISSING] slug="${t.slug.padEnd(30)}" -> Needs creation or alias mapping to canonical company`);
    }
  }
}

checkAll().catch(console.error).finally(() => prisma.$disconnect());
