const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const VERTICAL_COMPANIES = [
  {
    slug: 'logistics',
    name: 'TransGlobal Freight & Logistics',
    tagline: 'Enterprise Freight Forwarding, Cargo Routing & Multi-Hub Fleet Tracking',
    description: 'Enterprise logistics operations center for domestic and international long-haul freight forwarding, multimodal cargo, and heavy fleet operations.',
    category: 'Logistics',
    variant: 'Freight Logistics',
    contactEmail: 'operations@transglobal-logistics.com',
    contactPhone: '+254700112233',
    address: 'Mombasa Road Logistics Corridor, Gate 4, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'barbershop',
    name: 'Crown & Blade Artisan Barbershop',
    tagline: 'Master Grooming, Executive Styling & Luxury Barbering Experience',
    description: 'Premier gentlemen barbering and grooming command center. Real-time chair appointments, queue management, stylist rotas, and signature product retail.',
    category: 'Barbershop',
    variant: 'Barbershop',
    contactEmail: 'appointments@crownandblade.co.ke',
    contactPhone: '+254711223344',
    address: 'The Promenade, Westlands, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'property-management',
    name: 'Haven Property Management Group',
    tagline: 'Comprehensive Residential & Commercial Asset Management',
    description: 'Dedicated property operations platform managing tenant leases, rent collections, vacancy rates, arrears management, and maintenance work orders.',
    category: 'Property Management',
    variant: 'Property Management',
    contactEmail: 'management@havenproperties.co.ke',
    contactPhone: '+254722334455',
    address: 'Haven Commercial Tower, Suite 7A, Kilimani, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'drycleaning',
    name: 'Pristine Garment Care & Dry Cleaning',
    tagline: 'Fabric Care Specialists, Delicate Garment Restoration & Pickup Services',
    description: 'Commercial dry cleaning and textile care facility with real-time barcode tracking, inspection workflows, press pipelines, and doorstep dispatch.',
    category: 'Drycleaning',
    variant: 'Drycleaning',
    contactEmail: 'care@pristinedrycleaners.com',
    contactPhone: '+254733445566',
    address: 'Valley Arcade Shopping Centre, Lavington, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'aurum-precious-metals-limitedl',
    name: 'Aurum Precious Metals Limited',
    tagline: 'Distinguished International Metals Trading & Physical Commodities Desk',
    description: 'International precious metals trading desk specializing in assayed gold bullion, copper cathode supply, vault storage, and Full Corporate Offers (FCO).',
    category: 'Company Portfolio',
    variant: 'Aurum Precious Metals',
    contactEmail: 'trading@aurum-precious-trading-limited.com',
    contactPhone: '+254799887766',
    address: 'Aurum Vault & Bullion Chambers, Upper Hill Financial District, Nairobi, Kenya',
    currency: 'USD',
  },
  {
    slug: 'aurum-precious-metals-limited',
    name: 'Aurum Precious Metals Limited',
    tagline: 'Distinguished International Metals Trading & Physical Commodities Desk',
    description: 'International precious metals trading desk specializing in assayed gold bullion, copper cathode supply, vault storage, and Full Corporate Offers (FCO).',
    category: 'Company Portfolio',
    variant: 'Aurum Precious Metals',
    contactEmail: 'trading@aurum-precious-trading-limited.com',
    contactPhone: '+254799887766',
    address: 'Aurum Vault & Bullion Chambers, Upper Hill Financial District, Nairobi, Kenya',
    currency: 'USD',
  },
  {
    slug: 'automotive-2',
    name: 'Vanguard Multi-Brand Dealership & Marketplace',
    tagline: 'Next-Generation Multi-Brand Dealership, Electric & Luxury Vehicle Inventory',
    description: 'Modern dealership marketplace featuring multi-brand vehicle inventory, virtual test-drive scheduling, financing pipelines, and certified vehicle inspections.',
    category: 'Automotive',
    variant: 'Car Dealership 2',
    contactEmail: 'sales@vanguardautomotive.com',
    contactPhone: '+254744556677',
    address: 'Two Rivers Auto Pavilion, Limuru Road, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'executive-coach',
    name: 'Flourish Leadership Executive Coaching',
    tagline: 'C-Suite Executive Advisory, High-Performance Leadership & Board Mentorship',
    description: 'Bespoke executive coaching practice for CEOs, founders, and senior directors. Confidential goal tracking, 360 review reviews, and session milestones.',
    category: 'Consultant & Coach',
    variant: 'Executive Coach (v1)',
    contactEmail: 'coach@flourishhub.com',
    contactPhone: '+254755667788',
    address: 'Riverside Executive Suites, Riverside Drive, Nairobi, Kenya',
    currency: 'USD',
  },
  {
    slug: 'public-speaking',
    name: 'Flourish Keynote & Public Speaking',
    tagline: 'Global Keynote Speaker, Global Summit Presentations & Moderation',
    description: 'Professional public speaking management center. Keynote bookings pipeline, speaker rider compliance, topic catalog, fee contracts, and media kit.',
    category: 'Public Speaking',
    variant: 'Standard Speaker Site',
    contactEmail: 'speaking@flourishhub.com',
    contactPhone: '+254766778899',
    address: 'KICC International Suite, Harambee Avenue, Nairobi, Kenya',
    currency: 'USD',
  },
  {
    slug: 'consultant-coach',
    name: 'Flourish Strategic Consulting & Coaching',
    tagline: 'Enterprise Management Consulting, Corporate Advisory & Strategy Execution',
    description: 'End-to-end management consultancy command center. Project milestone tracking, client deliverables, engagement scoping, and retainer billing.',
    category: 'Consultant & Coach',
    variant: 'Consultant & Coach',
    contactEmail: 'advisory@flourishhub.com',
    contactPhone: '+254777889900',
    address: 'Delta Corner Towers, Westlands, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'delivery-logistics',
    name: 'SwiftDispatch Last-Mile Delivery & Courier',
    tagline: 'Rapid Urban Courier, Same-Day Dispatch & On-Demand Rider Management',
    description: 'Last-mile urban dispatch operations hub. Rider zone assignments, active parcel tracking, delivery success metrics, and proof-of-delivery receipts.',
    category: 'Delivery & Logistics',
    variant: 'Last-Mile Delivery',
    contactEmail: 'dispatch@swiftdelivery.co.ke',
    contactPhone: '+254788990011',
    address: 'Industrial Area Central Dispatch Depot, Nairobi, Kenya',
    currency: 'KES',
  },
  {
    slug: 'automotive-store',
    name: 'Apex Auto Parts & Motor Store',
    tagline: 'Genuine OEM Replacement Parts, Vehicle Accessories & Automotive Hardware',
    description: 'Specialized automotive retail and aftermarket parts store. Vehicle compatibility lookup, parts inventory, brake pads, fluids, tyres, and warranties.',
    category: 'Automotive Store',
    variant: 'Automotive Store',
    contactEmail: 'parts@apexautostore.co.ke',
    contactPhone: '+254799001122',
    address: 'Kirinyaga Road Motor Centre, Nairobi CBD, Kenya',
    currency: 'KES',
  }
];

async function seed() {
  console.log('Seeding missing vertical companies for exact slug resolution...\n');
  for (const c of VERTICAL_COMPANIES) {
    const existing = await prisma.company.findUnique({
      where: { slug: c.slug }
    });

    if (existing) {
      console.log(`[ALREADY EXISTS] ${c.slug} (id: ${existing.id})`);
      if (c.slug === 'automotive-store') {
        const existingWebsite = await prisma.website.findUnique({ where: { companyId: existing.id } });
        if (existingWebsite && existingWebsite.templateKey !== 'ecommerce-accessories@v1') {
          await prisma.website.update({
            where: { id: existingWebsite.id },
            data: { templateKey: 'ecommerce-accessories@v1' },
          });
          console.log(`[UPDATED WEBSITE] ${c.slug} -> templateKey="ecommerce-accessories@v1"`);
        }
      }
    } else {
      const created = await prisma.company.create({
        data: {
          slug: c.slug,
          name: c.name,
          tagline: c.tagline,
          description: c.description,
          category: c.category,
          variant: c.variant,
          contactEmail: c.contactEmail,
          contactPhone: c.contactPhone,
          address: c.address,
          currency: c.currency,
          hasWebsite: true,
          showOnGhuba: true,
        }
      });
      console.log(`[CREATED] ${c.slug} (id: ${created.id}) -> category="${c.category}" variant="${c.variant}"`);
    }
  }
  console.log('\nSeed complete.');
}

seed().catch(console.error).finally(() => prisma.$disconnect());
