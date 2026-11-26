/**
 * lib/crm/industryMessagingLibrary.ts
 *
 * Authoritative SalesmanPro Business Benefits Matrix & 20-Industry Outreach Library.
 * Grounded strictly in production-verified capabilities (161.97.149.171).
 * Shared across Campaign Studio, AI Lead Assistant, and Mascot outreach drafting.
 */

export interface BusinessBenefitMatrixRow {
  id: string;
  problem: string;
  consequence: string;
  capability: string;
  targetCustomer: string;
  outcome: string;
  customerMessage: string;
}

export interface IndustryOutreachTemplate {
  id: string;
  industry: string;
  segment: string;
  emailSubject: string;
  oneSentenceValueProp: string;
  threeBenefits: [string, string, string];
  suggestedDemo: string;
  emailBody: string;
  whatsappIntro: string;
  ctaLabel: string;
}

export const BUSINESS_BENEFITS_MATRIX: BusinessBenefitMatrixRow[] = [
  {
    id: "unified_ops",
    problem: "Juggling WhatsApp, notebooks, spreadsheets & separate apps",
    consequence: "Lost orders, double work, high software costs",
    capability: "Unified All-in-One Workspace",
    targetCustomer: "All SMEs",
    outcome: "One login for sales, stock, customers, website & payments",
    customerMessage: "Stop jumping between notebooks, WhatsApp chats, and spreadsheets — run your daily operations from one place.",
  },
  {
    id: "stock_control",
    problem: "Manual stock tracking",
    consequence: "Stockouts on fast movers, dead stock, shrinkage",
    capability: "Real-Time Inventory, Audits & Barcode Labels",
    targetCustomer: "Retail, Hardware, Supermarkets, Fashion",
    outcome: "Know exact stock on hand and what needs restocking",
    customerMessage: "Always know what is in stock, what is selling fastest, and when to reorder — without manual counting.",
  },
  {
    id: "walk_in_dependence",
    problem: "Depending only on walk-in foot traffic",
    consequence: "Flat sales on slow days",
    capability: "Online Storefront + Ghuba Marketplace Sync",
    targetCustomer: "Retail, Fashion, Electronics, Furniture",
    outcome: "Customers browse and order 24/7 online",
    customerMessage: "Keep selling even after you close your shop — give customers a simple online storefront they can order from anytime.",
  },
  {
    id: "no_website",
    problem: "No professional business website",
    consequence: "Lost credibility vs. competitors",
    capability: "Website Builder + Custom Domains",
    targetCustomer: "Startups, SMEs, Service Providers",
    outcome: "Launch a mobile-friendly business site without hiring developers",
    customerMessage: "Give your business a professional website where customers can see your offerings and reach you with confidence.",
  },
  {
    id: "manual_payments",
    problem: "Manual M-Pesa confirmation & paper receipts",
    consequence: "Slow queues, fake SMS risk, messy books",
    capability: "POS + M-Pesa STK Push, Paystack & Payment Links",
    targetCustomer: "Retail, Restaurants, Services, Schools",
    outcome: "Faster checkout and automatic payment tracking",
    customerMessage: "Accept M-Pesa and card payments smoothly, issue clean receipts, and keep every payment automatically recorded.",
  },
  {
    id: "missed_appointments",
    problem: "Missed appointments & double bookings",
    consequence: "Lost revenue and frustrated clients",
    capability: "Bookings, Calendar & Staff Scheduling",
    targetCustomer: "Salons, Barbershops, Clinics, Consultants",
    outcome: "Organized daily schedules and more clients served",
    customerMessage: "Fewer missed appointments, cleaner daily schedules, and an easier way for clients to book your services.",
  },
  {
    id: "untracked_jobs",
    problem: "Untracked repair/service jobs",
    consequence: "Customer disputes over costs or status",
    capability: "Service Job Cards & Client History",
    targetCustomer: "Workshops, Cleaning, Repair, Salons",
    outcome: "Clear job progress, parts used, and approval history",
    customerMessage: "Track every client job from drop-off to completion so nothing gets forgotten and billing is always clear.",
  },
  {
    id: "lost_inquiries",
    problem: "Lost customer inquiries & zero follow-up",
    consequence: "Warm prospects go to competitors",
    capability: "Built-in Store CRM, Tasks & Multi-Channel Outreach",
    targetCustomer: "Real Estate, B2B, Retail, Services",
    outcome: "Every inquiry logged with timely follow-ups",
    customerMessage: "Never lose a serious inquiry in a busy chat thread — keep every prospect organized with clear follow-up reminders.",
  },
  {
    id: "profit_visibility",
    problem: "Not knowing true profit or top sellers",
    consequence: "Cash-flow surprises & blind decisions",
    capability: "Real-Time Sales, Expense & Profit Analytics",
    targetCustomer: "All Business Owners",
    outcome: "Clear visibility into revenue, expenses, and best-sellers",
    customerMessage: "See what is actually making you money each day — sales, expenses, and top-performing items in one clear view.",
  },
  {
    id: "branch_accountability",
    problem: "Multi-branch & staff accountability gaps",
    consequence: "Losses, unauthorized discounts, blind spots",
    capability: "Roles & Permissions, Staff Attendance, Multi-Branch Transfer",
    targetCustomer: "Established SMEs, Multi-shop Owners",
    outcome: "Full control over staff actions across every branch",
    customerMessage: "Know what is happening across your team and branches even when you are not physically at the counter.",
  },
  {
    id: "school_admin",
    problem: "Disorganized school/course administration",
    consequence: "Parent complaints, unpaid fees, manual report cards",
    capability: "School Management + Parent Portal + LMS",
    targetCustomer: "Schools, Academies, Trainers",
    outcome: "Organized classes, attendance, fees, and online courses",
    customerMessage: "Keep classes, student records, parent updates, and fee tracking organized in one structured system.",
  },
  {
    id: "admin_time_sink",
    problem: "Hours wasted writing product copy & promos",
    consequence: "Outdated catalog and inconsistent marketing",
    capability: "AI Business Assistant (Selly) & AI Studio",
    targetCustomer: "Busy Owners, Small Teams",
    outcome: "Draft descriptions, promos, and summaries in minutes",
    customerMessage: "Spend less time writing product descriptions and updates — let your built-in business assistant draft them for you.",
  },
];

function buildStandardEmail(params: {
  hook: string;
  benefits: [string, string, string];
  closing: string;
}): string {
  return `{{greeting}}

${params.hook}

With **SalesmanPro**, your business can:
• ${params.benefits[0]}
• ${params.benefits[1]}
• ${params.benefits[2]}

${params.closing}

Kind regards,
SalesmanPro Team — Tulivu Apps`;
}

export const INDUSTRY_OUTREACH_LIBRARY: IndustryOutreachTemplate[] = [
  {
    id: "retail_shops",
    industry: "Retail Shops",
    segment: "Retailers & Product Sellers",
    emailSubject: "Keep your shop stock, sales, and online orders in sync",
    oneSentenceValueProp: "Connect your walk-in counter, inventory, M-Pesa payments, and online store in one place.",
    threeBenefits: [
      "Always know exact stock on hand across your shop and online storefront.",
      "Speed up checkout with built-in POS, receipts, and M-Pesa/card payments.",
      "Let customers browse and order 24/7 even after closing hours.",
    ],
    suggestedDemo: "Add 1 product -> counter POS sale -> stock auto-deducts across web & shop.",
    emailBody: buildStandardEmail({
      hook: "Many retail shop owners lose sales to unexpected stockouts or spend evenings reconciling manual books against M-Pesa messages. SalesmanPro connects your in-store counter, inventory, and online storefront into one practical workspace.",
      benefits: [
        "Always know exact stock on hand across your shop and online storefront.",
        "Speed up checkout with built-in POS, receipts, and M-Pesa/card payments.",
        "Let customers browse and order 24/7 even after closing hours.",
      ],
      closing: "Would you be open to a quick 5-minute walkthrough set up for a retail shop?",
    }),
    whatsappIntro: "Hello {{firstName}}, I'm reaching out from SalesmanPro (Tulivu Apps). We help retail shops connect their counter POS, stock tracking, M-Pesa receipts, and an online store in one place. Would you be open to a quick 2-minute demo?",
    ctaLabel: "See Retail Walkthrough",
  },
  {
    id: "supermarkets_groceries",
    industry: "Supermarkets & Grocery Stores",
    segment: "Retailers & Product Sellers",
    emailSubject: "Faster checkout and tighter stock control for your store",
    oneSentenceValueProp: "Run multi-counter barcode POS, stock audits, and supplier orders from one system.",
    threeBenefits: [
      "Run fast multi-counter barcode POS with 80mm thermal receipts and M-Pesa.",
      "Catch shrinkage early with structured stock audits and staff permissions.",
      "Track suppliers, purchase orders, and daily profit margins clearly.",
    ],
    suggestedDemo: "Multi-counter checkout + stock audit + daily margin report.",
    emailBody: buildStandardEmail({
      hook: "High-volume grocery and supermarket operations depend on fast checkout queues and tight inventory control. SalesmanPro gives your team multi-counter POS, stock audits, and supplier tracking in one connected system.",
      benefits: [
        "Run fast multi-counter barcode POS with 80mm thermal receipts and M-Pesa.",
        "Catch shrinkage early with structured stock audits and staff permissions.",
        "Track suppliers, purchase orders, and daily profit margins clearly.",
      ],
      closing: "Would you like to see a brief 5-minute demonstration of our multi-counter POS and stock audit workflow?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps supermarkets and grocery stores run fast multi-counter barcode POS, stock audits, and M-Pesa reconciliation in one system. Can I share a quick demo?",
    ctaLabel: "Explore Supermarket POS",
  },
  {
    id: "electronics",
    industry: "Electronics Businesses",
    segment: "Retailers & Product Sellers",
    emailSubject: "Showcase your gadgets online while tracking every item in stock",
    oneSentenceValueProp: "Manage high-value stock, sell via your website and Ghuba marketplace, and verify M-Pesa instantly.",
    threeBenefits: [
      "Track high-value inventory accurately across branches and staff.",
      "Publish a clean online storefront with optional Ghuba marketplace visibility.",
      "Issue clean digital receipts and accept M-Pesa or card payments smoothly.",
    ],
    suggestedDemo: "Publish a gadget -> online M-Pesa checkout -> instant receipt & stock update.",
    emailBody: buildStandardEmail({
      hook: "Electronics buyers almost always compare specs and prices online before visiting a shop. SalesmanPro gives you a professional online storefront synced directly with your in-store stock and POS.",
      benefits: [
        "Track high-value inventory accurately across branches and staff.",
        "Publish a clean online storefront with optional Ghuba marketplace visibility.",
        "Issue clean digital receipts and accept M-Pesa or card payments smoothly.",
      ],
      closing: "Would you be interested in a quick 5-minute walkthrough tailored for an electronics store?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro lets electronics shops sell online and in-store from the same stock list with instant M-Pesa receipts. Would you like a quick 2-minute overview?",
    ctaLabel: "See Electronics Demo",
  },
  {
    id: "clothing_fashion",
    industry: "Clothing & Fashion Stores",
    segment: "Retailers & Product Sellers",
    emailSubject: "Sell your latest arrivals online without losing track of sizes",
    oneSentenceValueProp: "Manage sizes/variants, publish mobile-friendly storefronts, and turn social shoppers into paid orders.",
    threeBenefits: [
      "Keep sizes, colors, and stock counts synced across shop and online orders.",
      "Share direct product and M-Pesa payment links with Instagram and WhatsApp buyers.",
      "Draft clean product descriptions and promo posts faster with built-in AI tools.",
    ],
    suggestedDemo: "Add sized item -> mobile storefront checkout -> AI product caption.",
    emailBody: buildStandardEmail({
      hook: "Keeping track of sizes and colors across walk-in shoppers and social media DMs is one of the biggest headaches in fashion retail. SalesmanPro keeps your entire catalog, stock, and online checkout organized in one place.",
      benefits: [
        "Keep sizes, colors, and stock counts synced across shop and online orders.",
        "Share direct product and M-Pesa payment links with Instagram and WhatsApp buyers.",
        "Draft clean product descriptions and promo posts faster with built-in AI tools.",
      ],
      closing: "Would you like to see how a fashion store runs on SalesmanPro in 5 minutes?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps fashion shops track sizes/stock and turn social inquiries into smooth online orders with M-Pesa. Open to a quick demo?",
    ctaLabel: "Explore Fashion Storefront",
  },
  {
    id: "hardware",
    industry: "Hardware Businesses",
    segment: "Retailers & Product Sellers",
    emailSubject: "Simplify quotations, bulk stock tracking, and counter sales",
    oneSentenceValueProp: "Issue fast quotations and invoices, track inventory across branches, and manage suppliers cleanly.",
    threeBenefits: [
      "Prepare clean quotations and invoices for contractors and walk-in buyers in seconds.",
      "Monitor stock levels and branch transfers across hundreds of SKUs.",
      "Track supplier bills, operating expenses, and daily sales from one dashboard.",
    ],
    suggestedDemo: "Create quotation -> convert to invoice -> stock deduction & M-Pesa receipt.",
    emailBody: buildStandardEmail({
      hook: "Hardware stores juggle hundreds of items, contractor quotations, and daily counter sales. SalesmanPro brings your quotations, stock tracking, supplier records, and POS into one clear workspace.",
      benefits: [
        "Prepare clean quotations and invoices for contractors and walk-in buyers in seconds.",
        "Monitor stock levels and branch transfers across hundreds of SKUs.",
        "Track supplier bills, operating expenses, and daily sales from one dashboard.",
      ],
      closing: "Would you be open to a short 5-minute walkthrough for hardware operations?",
    }),
    whatsappIntro: "Hello {{firstName}}, we help hardware stores manage quotations, stock levels, supplier bills, and counter sales in one clean system. Would a brief demo be helpful?",
    ctaLabel: "See Hardware Workflow",
  },
  {
    id: "restaurants_food",
    industry: "Restaurants & Food Businesses",
    segment: "Hospitality & Food",
    emailSubject: "Keep counter orders, kitchen tickets, and online orders flowing smoothly",
    oneSentenceValueProp: "Connect your online menu, counter POS, kitchen display (KDS), and delivery tracking in one workflow.",
    threeBenefits: [
      "Send walk-in and online orders straight to your Kitchen Display System (KDS).",
      "Publish an online menu with M-Pesa and card checkout.",
      "Track rider dispatch and daily food sales without paper ticket mix-ups.",
    ],
    suggestedDemo: "Online/POS food order -> KDS screen -> rider dispatch tracking.",
    emailBody: buildStandardEmail({
      hook: "During peak lunch or dinner hours, orders coming from walk-in guests and phone/WhatsApp messages can easily collide. SalesmanPro connects your menu website, counter POS, kitchen display, and delivery tracking in one flow.",
      benefits: [
        "Send walk-in and online orders straight to your Kitchen Display System (KDS).",
        "Publish an online menu with M-Pesa and card checkout.",
        "Track rider dispatch and daily food sales without paper ticket mix-ups.",
      ],
      closing: "Would you like to see a quick 5-minute restaurant workflow walkthrough?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro brings restaurant POS, kitchen display (KDS), online menu, and M-Pesa checkout together. Interested in a quick 2-minute demo?",
    ctaLabel: "See Restaurant Demo",
  },
  {
    id: "salons_barbershops",
    industry: "Salons & Barbershops",
    segment: "Service Providers",
    emailSubject: "Fewer missed appointments and smoother client bookings",
    oneSentenceValueProp: "Let clients book online, organize stylist schedules, and keep every client's service history.",
    threeBenefits: [
      "Give clients an easy online booking page so fewer appointments slip through.",
      "Keep stylist and barber schedules organized without double-bookings.",
      "Track repeat-client history, service POS, and M-Pesa payments cleanly.",
    ],
    suggestedDemo: "Client books time slot -> stylist calendar -> service checkout.",
    emailBody: buildStandardEmail({
      hook: "Back-and-forth booking texts and forgotten appointments cost salons and barbershops valuable chair time. SalesmanPro gives your business a clean booking website, staff schedule calendar, and client history in one place.",
      benefits: [
        "Give clients an easy online booking page so fewer appointments slip through.",
        "Keep stylist and barber schedules organized without double-bookings.",
        "Track repeat-client history, service POS, and M-Pesa payments cleanly.",
      ],
      closing: "Would you be open to a quick 5-minute walkthrough built for salons and barbershops?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro gives salons and barbershops online booking, staff calendars, client history, and M-Pesa checkout so fewer appointments are missed. Quick demo?",
    ctaLabel: "See Booking Demo",
  },
  {
    id: "clinics_healthcare",
    industry: "Clinics & Healthcare Providers",
    segment: "Service Providers",
    emailSubject: "Organized appointment scheduling and clinic administration",
    oneSentenceValueProp: "Streamline patient appointments, practitioner schedules, and clinic billing in a structured workspace.",
    threeBenefits: [
      "Coordinate patient appointments and doctor calendars without front-desk bottlenecks.",
      "Maintain structured billing, receipts, and M-Pesa/card payment records.",
      "Keep administrative inquiries separate and privacy-conscious.",
    ],
    suggestedDemo: "Appointment booking -> practitioner schedule -> clinic billing.",
    emailBody: buildStandardEmail({
      hook: "Patients notice immediately when a clinic's scheduling and billing run smoothly. SalesmanPro provides structured appointment calendars, practitioner scheduling, and clean billing administration in one workspace.",
      benefits: [
        "Coordinate patient appointments and doctor calendars without front-desk bottlenecks.",
        "Maintain structured billing, receipts, and M-Pesa/card payment records.",
        "Keep administrative inquiries separate and privacy-conscious.",
      ],
      closing: "Would you like a brief walkthrough of our clinic scheduling and administration workspace?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps clinics organize patient appointments, doctor schedules, and billing in one structured portal. Open to a brief walkthrough?",
    ctaLabel: "Explore Clinic Workspace",
  },
  {
    id: "real_estate",
    industry: "Real Estate Businesses",
    segment: "Property & Real Estate",
    emailSubject: "Publish your listings professionally and follow up every buyer inquiry",
    oneSentenceValueProp: "Showcase properties on your website, capture buyer/tenant leads in CRM, and schedule showings.",
    threeBenefits: [
      "Present available properties on your own branded website cleanly.",
      "Capture every buyer and tenant inquiry directly into your built-in CRM.",
      "Track property showings, offers, and agent follow-up tasks without losing leads.",
    ],
    suggestedDemo: "Publish property listing -> inquiry enters CRM -> schedule showing.",
    emailBody: buildStandardEmail({
      hook: "In real estate, serious buyer and tenant inquiries go cold quickly when they are buried across personal phones and chat threads. SalesmanPro pairs a branded property website with a built-in lead CRM and showing tracker.",
      benefits: [
        "Present available properties on your own branded website cleanly.",
        "Capture every buyer and tenant inquiry directly into your built-in CRM.",
        "Track property showings, offers, and agent follow-up tasks without losing leads.",
      ],
      closing: "Would you be open to a quick 5-minute real estate walkthrough?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro gives real estate teams a property website plus a built-in CRM that tracks every buyer/tenant inquiry and showing. Want a quick look?",
    ctaLabel: "See Real Estate Demo",
  },
  {
    id: "property_managers",
    industry: "Property Managers",
    segment: "Property & Real Estate",
    emailSubject: "Cleaner tenant billing, invoices, and property inquiry tracking",
    oneSentenceValueProp: "Centralize tenant records, rent invoices, M-Pesa receipts, and vacant unit inquiries.",
    threeBenefits: [
      "Organize tenant billing, invoices, and payment histories in one place.",
      "List vacant units online and track prospective tenant inquiries cleanly.",
      "Generate clear monthly summaries for landlords and property owners.",
    ],
    suggestedDemo: "Tenant rent invoice -> M-Pesa payment record -> vacant unit CRM.",
    emailBody: buildStandardEmail({
      hook: "Managing tenant rent tracking, receipts, and vacant-unit inquiries across spreadsheets creates unnecessary errors every month. SalesmanPro keeps tenant billing, unit records, and inquiries organized in one dashboard.",
      benefits: [
        "Organize tenant billing, invoices, and payment histories in one place.",
        "List vacant units online and track prospective tenant inquiries cleanly.",
        "Generate clear monthly summaries for landlords and property owners.",
      ],
      closing: "Would you like to see a quick walkthrough of how property managers organize operations on SalesmanPro?",
    }),
    whatsappIntro: "Hello {{firstName}}, we help property managers organize tenant billing, invoices, and vacant-unit inquiries in one place. Would a quick 2-minute overview be useful?",
    ctaLabel: "Explore Property Tools",
  },
  {
    id: "schools_education",
    industry: "Schools & Educational Institutions",
    segment: "Education & Training",
    emailSubject: "Bring classes, parent updates, and fee tracking into one school portal",
    oneSentenceValueProp: "Manage classes, attendance, report cards, parent portals, and fee structures from one system.",
    threeBenefits: [
      "Track school fees, balances, and M-Pesa/card payments transparently.",
      "Give parents and students a structured portal for attendance and report cards.",
      "Manage classes, staff, library, transport, and school events in one system.",
    ],
    suggestedDemo: "Fee ledger + parent/student portal + class attendance.",
    emailBody: buildStandardEmail({
      hook: "Schools spend enormous administrative time reconciling fee balances, preparing report cards, and updating parents across separate tools. SalesmanPro unifies school operations, fee tracking, and parent portals in one workspace.",
      benefits: [
        "Track school fees, balances, and M-Pesa/card payments transparently.",
        "Give parents and students a structured portal for attendance and report cards.",
        "Manage classes, staff, library, transport, and school events in one system.",
      ],
      closing: "Would you be open to a brief walkthrough of our school management portal?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps schools manage classes, attendance, report cards, parent portals, and fee tracking in one system. Open to a quick walkthrough?",
    ctaLabel: "See School Portal",
  },
  {
    id: "online_courses",
    industry: "Online Course Providers",
    segment: "Education & Training",
    emailSubject: "Host, sell, and manage your online courses from your own branded site",
    oneSentenceValueProp: "Build courses, enroll students, collect M-Pesa/card fees, and track learner progress in one place.",
    threeBenefits: [
      "Launch a branded course website without stitching together foreign platforms.",
      "Accept local M-Pesa and card payments directly at enrollment.",
      "Organize lessons, assignments, cohorts, and learner progress cleanly.",
    ],
    suggestedDemo: "Course builder -> student M-Pesa enrollment -> learner view.",
    emailBody: buildStandardEmail({
      hook: "Running online courses often means juggling a foreign LMS, a separate website, and manual M-Pesa confirmations. SalesmanPro lets you build, sell, and deliver courses with built-in local payments on your own site.",
      benefits: [
        "Launch a branded course website without stitching together foreign platforms.",
        "Accept local M-Pesa and card payments directly at enrollment.",
        "Organize lessons, assignments, cohorts, and learner progress cleanly.",
      ],
      closing: "Would you like a quick 5-minute walkthrough of our course builder and enrollment flow?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro lets trainers build and sell online courses with M-Pesa/card checkout on their own branded site. Want a quick demo?",
    ctaLabel: "Explore Course Builder",
  },
  {
    id: "automotive",
    industry: "Automotive Workshops & Dealerships",
    segment: "Service Providers",
    emailSubject: "Track every vehicle job card, parts used, and customer approval",
    oneSentenceValueProp: "Manage workshop job cards, spare parts inventory, vehicle listings, and customer billing cleanly.",
    threeBenefits: [
      "Track every vehicle from intake to completion with structured job cards.",
      "Tie spare parts inventory directly to jobs and customer invoices.",
      "Showcase vehicles or services online with clean M-Pesa/card billing.",
    ],
    suggestedDemo: "Open vehicle job card -> add parts -> invoice & receipt.",
    emailBody: buildStandardEmail({
      hook: "Automotive workshops lose margin when spare parts, labor, and customer approvals aren't tied cleanly to each vehicle job. SalesmanPro connects job cards, parts inventory, and customer billing in one workspace.",
      benefits: [
        "Track every vehicle from intake to completion with structured job cards.",
        "Tie spare parts inventory directly to jobs and customer invoices.",
        "Showcase vehicles or services online with clean M-Pesa/card billing.",
      ],
      closing: "Would you be open to a quick 5-minute automotive walkthrough?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps automotive workshops track job cards, spare parts, and client billing — or showcase vehicles online. Quick demo?",
    ctaLabel: "See Automotive Demo",
  },
  {
    id: "cleaning",
    industry: "Cleaning Businesses",
    segment: "Service Providers",
    emailSubject: "Schedule jobs, assign teams, and collect payments without chaos",
    oneSentenceValueProp: "Accept cleaning bookings online, dispatch staff, track job completion, and send payment links.",
    threeBenefits: [
      "Let residential and commercial clients book services online easily.",
      "Assign cleaning crews and track scheduled jobs from one calendar.",
      "Send clean M-Pesa/card payment links and track repeat clients.",
    ],
    suggestedDemo: "Client books cleaning -> assign crew -> send M-Pesa payment link.",
    emailBody: buildStandardEmail({
      hook: "Coordinating cleaning bookings, crew schedules, and client payments over phone calls gets chaotic as your client list grows. SalesmanPro organizes bookings, staff assignments, and billing in one simple dashboard.",
      benefits: [
        "Let residential and commercial clients book services online easily.",
        "Assign cleaning crews and track scheduled jobs from one calendar.",
        "Send clean M-Pesa/card payment links and track repeat clients.",
      ],
      closing: "Would you like a brief 5-minute walkthrough tailored for cleaning services?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps cleaning companies manage bookings, crew schedules, and client M-Pesa payments from one dashboard. Quick 2-min peek?",
    ctaLabel: "See Cleaning Workflow",
  },
  {
    id: "logistics",
    industry: "Logistics & Delivery Companies",
    segment: "Established Businesses",
    emailSubject: "Coordinate deliveries, vehicles, and customer tracking in one place",
    oneSentenceValueProp: "Manage delivery requests, fleet/drivers, proof of delivery, and customer billing cleanly.",
    threeBenefits: [
      "Organize dispatch queues and assign riders or vehicles cleanly.",
      "Give customers live delivery tracking and proof of delivery.",
      "Track fleet records, expenses, and shipping customer accounts in one system.",
    ],
    suggestedDemo: "Create delivery -> assign rider -> live tracking & proof.",
    emailBody: buildStandardEmail({
      hook: "Customers constantly call asking where their parcel is — and dispatch teams lose hours coordinating drivers manually. SalesmanPro brings delivery dispatch, fleet visibility, and live customer tracking into one platform.",
      benefits: [
        "Organize dispatch queues and assign riders or vehicles cleanly.",
        "Give customers live delivery tracking and proof of delivery.",
        "Track fleet records, expenses, and shipping customer accounts in one system.",
      ],
      closing: "Would you be open to a quick 5-minute logistics workflow walkthrough?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro helps delivery & logistics teams manage dispatch, riders, and live customer tracking in one place. Open to a brief walkthrough?",
    ctaLabel: "Explore Logistics Tools",
  },
  {
    id: "consultants",
    industry: "Consultants & Professional Services",
    segment: "Service Providers",
    emailSubject: "A professional website, client booking, and invoicing in one place",
    oneSentenceValueProp: "Present your expertise online, schedule sessions, track clients in CRM, and send invoices.",
    threeBenefits: [
      "Publish a polished website that showcases your services and expertise.",
      "Let clients book consultations directly onto your calendar.",
      "Keep client notes, follow-up tasks, and invoices organized in one place.",
    ],
    suggestedDemo: "Client books consultation -> CRM profile -> invoice & payment link.",
    emailBody: buildStandardEmail({
      hook: "Independent consultants and professional firms lose billable hours chasing calendars, scattered client emails, and manual invoices. SalesmanPro gives you a professional website, booking calendar, client CRM, and invoicing in one place.",
      benefits: [
        "Publish a polished website that showcases your services and expertise.",
        "Let clients book consultations directly onto your calendar.",
        "Keep client notes, follow-up tasks, and invoices organized in one place.",
      ],
      closing: "Would you like a quick 5-minute walkthrough tailored for consulting practices?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro gives consultants a professional site, client booking calendar, CRM, and invoicing in one workspace. Quick look?",
    ctaLabel: "See Consulting Demo",
  },
  {
    id: "tourism_travel",
    industry: "Tourism & Travel Businesses",
    segment: "Service Providers",
    emailSubject: "Showcase tour packages online and manage traveler bookings smoothly",
    oneSentenceValueProp: "Publish destinations and tour packages on your website, capture inquiries, and collect bookings.",
    threeBenefits: [
      "Showcase destinations and tour packages visually on your own website.",
      "Capture every traveler inquiry in a structured CRM with follow-up reminders.",
      "Collect M-Pesa and card deposits smoothly with instant confirmation.",
    ],
    suggestedDemo: "Publish tour package -> traveler inquiry -> booking & deposit.",
    emailBody: buildStandardEmail({
      hook: "Travelers decide with their eyes — and book with the operator who responds fastest and most professionally. SalesmanPro pairs a visual tour-package website with a lead CRM and smooth online payment links.",
      benefits: [
        "Showcase destinations and tour packages visually on your own website.",
        "Capture every traveler inquiry in a structured CRM with follow-up reminders.",
        "Collect M-Pesa and card deposits smoothly with instant confirmation.",
      ],
      closing: "Would you be open to a short 5-minute travel & tours walkthrough?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro lets travel operators showcase tour packages online, track inquiries in CRM, and collect M-Pesa/card bookings smoothly. Quick demo?",
    ctaLabel: "Explore Travel Tools",
  },
  {
    id: "event_organizers",
    industry: "Event Organizers",
    segment: "Service Providers",
    emailSubject: "Sell event tickets online with instant M-Pesa confirmation & check-in",
    oneSentenceValueProp: "Publish event pages, sell tickets via M-Pesa/Paystack, and track attendees effortlessly.",
    threeBenefits: [
      "Launch clean event pages and sell tickets online with M-Pesa and cards.",
      "Eliminate manual M-Pesa screenshot verification.",
      "Track ticket buyers and attendee check-ins from one dashboard.",
    ],
    suggestedDemo: "Create event -> online ticket purchase -> attendee check-in list.",
    emailBody: buildStandardEmail({
      hook: "Verifying M-Pesa ticket screenshots manually on WhatsApp before an event is stressful and error-prone. SalesmanPro automates event pages, M-Pesa/card ticket sales, and attendee lists in one workspace.",
      benefits: [
        "Launch clean event pages and sell tickets online with M-Pesa and cards.",
        "Eliminate manual M-Pesa screenshot verification.",
        "Track ticket buyers and attendee check-ins from one dashboard.",
      ],
      closing: "Would you like to see a quick 5-minute walkthrough of our event ticketing flow?",
    }),
    whatsappIntro: "Hello {{firstName}}, SalesmanPro lets event organizers sell tickets online with M-Pesa/card and track attendees automatically. Quick demo?",
    ctaLabel: "See Ticketing Demo",
  },
  {
    id: "general_sme",
    industry: "General Small Businesses",
    segment: "Small Business Owners",
    emailSubject: "One simple workspace to organize your business and reach customers",
    oneSentenceValueProp: "Replace notebooks and scattered apps with one platform for website, sales, customers, and payments.",
    threeBenefits: [
      "Manage products or services, customers, sales, and expenses from one place.",
      "Launch a professional business website with M-Pesa and card checkout.",
      "See daily performance clearly and save time with built-in AI assistance.",
    ],
    suggestedDemo: "Clean dashboard + website + M-Pesa payment link.",
    emailBody: buildStandardEmail({
      hook: "Running a business involves far more than making sales — keeping track of customers, stock or bookings, payments, and daily records across separate tools takes hours every week. SalesmanPro brings those essentials into one workspace.",
      benefits: [
        "Manage products or services, customers, sales, and expenses from one place.",
        "Launch a professional business website with M-Pesa and card checkout.",
        "See daily performance clearly and save time with built-in AI assistance.",
      ],
      closing: "You don't have to adopt everything on day one. Would you be open to a quick 5-minute walkthrough?",
    }),
    whatsappIntro: "Hello {{firstName}}, I'm reaching out from SalesmanPro (Tulivu Apps). We help small businesses bring their website, sales/bookings, M-Pesa payments, and customers into one simple workspace. Quick 2-min demo?",
    ctaLabel: "Explore SalesmanPro",
  },
  {
    id: "new_entrepreneurs",
    industry: "New Entrepreneurs & Startups",
    segment: "New Entrepreneurs",
    emailSubject: "Launch your business online with the right tools from day one",
    oneSentenceValueProp: "Start with a professional website, payment links, and customer tracker without heavy upfront cost.",
    threeBenefits: [
      "Publish a credible business website quickly without hiring developers.",
      "Accept M-Pesa and card payments smoothly from your very first customer.",
      "Use built-in AI tools to draft product descriptions and marketing copy fast.",
    ],
    suggestedDemo: "Pick business type -> publish website -> create first payment link.",
    emailBody: buildStandardEmail({
      hook: "Starting a new business shouldn't require paying for four different software subscriptions or hiring a developer just to look professional. SalesmanPro gives new founders a website, payments, and customer tools ready from day one.",
      benefits: [
        "Publish a credible business website quickly without hiring developers.",
        "Accept M-Pesa and card payments smoothly from your very first customer.",
        "Use built-in AI tools to draft product descriptions and marketing copy fast.",
      ],
      closing: "Would you like to preview how quickly you can launch your business workspace on SalesmanPro?",
    }),
    whatsappIntro: "Hello {{firstName}}, launching a new business? SalesmanPro gives you a website, M-Pesa/card payments, and customer tracking in one place from day one. Want a quick look?",
    ctaLabel: "Launch Your Workspace",
  },
];
