/**
 * lib/marketplace/brandModelCatalog.ts
 *
 * Authoritative dependent Brand/Make -> Model catalogues for Vehicles, Motorcycles,
 * and Electronics. Supports custom seller-entered values where allowed.
 */

export const VEHICLE_MAKE_MODELS: Record<string, string[]> = {
  Toyota: [
    "Corolla", "Fielder", "Axio", "Premio", "Allion", "Auris", "Vitz", "Passo", "ist",
    "Probox", "Succeed", "Wish", "Noah", "Voxy", "Alphard", "Vellfire", "Hiace",
    "RAV4", "Harrier", "Vanguard", "Kluger", "Fortuner", "Land Cruiser", "Land Cruiser Prado",
    "Hilux", "C-HR", "Mark X", "Crown", "Camry", "Prius", "Aqua", "Sienta", "Rush",
  ],
  Nissan: [
    "Note", "Tiida", "March", "Sylphy", "Bluebird", "Teana", "Sunny", "AD Van",
    "X-Trail", "Qashqai", "Juke", "Murano", "Patrol", "Navara", "NP300",
    "Serena", "Caravan", "NV200", "NV350", "Dualis", "Fuga", "Wingroad",
  ],
  "Mercedes-Benz": [
    "C-Class (C180/C200/C250)", "E-Class (E200/E250/E350)", "S-Class", "A-Class", "B-Class",
    "CLA", "GLA", "GLC", "GLE", "GLS", "G-Class", "ML-Class", "Sprinter", "Vito", "Actros",
  ],
  BMW: [
    "1 Series", "2 Series", "3 Series (318i/320i/328i)", "4 Series", "5 Series (520i/525i/530i)",
    "7 Series", "X1", "X2", "X3", "X4", "X5", "X6", "X7",
  ],
  Subaru: [
    "Impreza", "WRX / STI", "Legacy", "Outback", "Forester", "XV / Crosstrek", "Exiga", "Levorg",
  ],
  Honda: [
    "Fit / Jazz", "Civic", "Accord", "CR-V", "HR-V", "Vezel", "Stepwgn", "Freed", "Insight", "Stream", "Airwave",
  ],
  Mazda: [
    "Demio / Mazda2", "Axela / Mazda3", "Atenza / Mazda6", "CX-3", "CX-5", "CX-8", "CX-9", "Biante", "Premacy", "BT-50",
  ],
  Volkswagen: [
    "Golf", "Polo", "Passat", "Jetta", "Tiguan", "Touareg", "Touran", "Amarok", "Transporter", "Crafter",
  ],
  "Land Rover": [
    "Range Rover", "Range Rover Sport", "Range Rover Evoque", "Range Rover Velar",
    "Discovery", "Discovery Sport", "Freelander 2", "Defender",
  ],
  Mitsubishi: [
    "Outlander", "RVR / ASX", "Pajero", "Pajero Sport", "L200 / Triton", "Lancer", "Galant Fortis", "Mirage", "Delica", "Canter",
  ],
  Ford: [
    "Ranger", "Everest", "EcoSport", "Escape / Kuga", "Explorer", "Focus", "Fiesta", "Mustang", "Transit",
  ],
  Audi: ["A3", "A4", "A5", "A6", "A7", "A8", "Q2", "Q3", "Q5", "Q7", "Q8"],
  Hyundai: ["Tucson", "Santa Fe", "Elantra", "Sonata", "i10", "i20", "i30", "Creta", "Kona", "H-1"],
  Kia: ["Sportage", "Sorento", "Seltos", "Rio", "Cerato", "Picanto", "Carnival"],
  Suzuki: ["Swift", "Alto", "Wagon R", "Jimny", "Vitara", "Escudo", "Baleno", "Ertiga", "Every"],
  Isuzu: ["D-Max", "MU-X", "NQR", "NPR", "NKR", "FRR", "FSR", "FVZ"],
  Peugeot: ["208", "308", "508", "2008", "3008", "5008"],
  Volvo: ["XC40", "XC60", "XC90", "S60", "V40", "V60"],
  Lexus: ["RX 350 / 450h", "NX 200t / 300h", "LX 570", "GX 460", "IS 250", "ES 350"],
  // Motorcycles & Commercial
  Bajaj: ["Boxer BM100", "Boxer BM125", "Boxer BM150", "Pulsar 150", "Pulsar NS200", "RE Auto Rickshaw"],
  TVS: ["HLX 125", "HLX 150", "Apache RTR 160", "Apache RTR 200", "Star LX", "King Deluxe"],
  Yamaha: ["Crux", "YBR 125", "FZ-S", "MT-07", "R15", "NMAX"],
  Haojue: ["HJ125", "HJ150", "KA150", "TR150"],
  Sinotruk: ["HOWO 371", "HOWO A7", "HOWO Tipper"],
  Foton: ["Auman", "Tunland", "View CS2"],
};

export const ELECTRONICS_BRAND_MODELS: Record<string, string[]> = {
  Apple: [
    "iPhone 16 Pro Max", "iPhone 16 Pro", "iPhone 16", "iPhone 15 Pro Max", "iPhone 15",
    "iPhone 14 Pro", "iPhone 14", "iPhone 13", "iPhone 12", "iPhone 11",
    "MacBook Air M3", "MacBook Air M2", "MacBook Air M1", "MacBook Pro 14\"", "MacBook Pro 16\"",
    "iPad Pro", "iPad Air", "iPad 10th Gen", "Apple Watch Series 10", "Apple Watch Ultra 2", "AirPods Pro 2",
  ],
  Samsung: [
    "Galaxy S24 Ultra", "Galaxy S24+", "Galaxy S24", "Galaxy S23 Ultra", "Galaxy S23",
    "Galaxy Z Fold 6", "Galaxy Z Flip 6", "Galaxy A55", "Galaxy A35", "Galaxy A15",
    "Galaxy Tab S9", "Galaxy Book 4", "Galaxy Watch 7", "Galaxy Buds 3 Pro",
  ],
  HP: [
    "EliteBook 840", "EliteBook 830", "ProBook 450", "Pavilion 15", "Envy x360",
    "Spectre x360", "Victus Gaming", "Omen 16", "HP 250",
  ],
  Dell: [
    "XPS 13", "XPS 15", "Latitude 5420", "Latitude 7430", "Inspiron 15", "Vostro 3520", "Alienware m16", "Precision",
  ],
  Lenovo: [
    "ThinkPad X1 Carbon", "ThinkPad T14", "ThinkPad L14", "IdeaPad Slim 3", "IdeaPad 5", "Yoga 7i", "Legion 5",
  ],
  Tecno: ["Camon 30", "Camon 20", "Spark 20", "Spark 10", "Phantom V Fold", "Phantom X2", "Pova 6"],
  Infinix: ["Note 40 Pro", "Note 30", "Hot 40", "Zero 30", "Smart 8", "GT 20 Pro"],
  Xiaomi: ["Redmi Note 13 Pro", "Redmi Note 13", "Redmi 13C", "Xiaomi 14", "Poco X6 Pro"],
  Google: ["Pixel 9 Pro", "Pixel 9", "Pixel 8 Pro", "Pixel 8", "Pixel 7a"],
  Sony: ["PlayStation 5", "PlayStation 5 Slim", "WH-1000XM5", "Alpha a7 IV", "Bravia XR"],
  LG: ["OLED C4", "NanoCell", "UHD 4K Smart TV", "InstaView Fridge"],
  Hisense: ["4K UHD Smart TV", "U6K Mini-LED", "Soundbar", "Double Door Fridge"],
};

export function getModelsForBrand(brand?: string | null, category?: string | null): string[] {
  if (!brand) return [];
  const clean = brand.trim().toLowerCase();
  const catLower = (category || "").toLowerCase();

  // Exact or case-insensitive lookup in vehicle makes
  for (const [make, models] of Object.entries(VEHICLE_MAKE_MODELS)) {
    if (make.toLowerCase() === clean) return models;
  }
  // Exact or case-insensitive lookup in electronics brands
  for (const [b, models] of Object.entries(ELECTRONICS_BRAND_MODELS)) {
    if (b.toLowerCase() === clean) return models;
  }
  // If category is vehicle-like, check partial match
  if (catLower.includes("car") || catLower.includes("vehicle") || catLower.includes("auto")) {
    for (const [make, models] of Object.entries(VEHICLE_MAKE_MODELS)) {
      if (make.toLowerCase().includes(clean) || clean.includes(make.toLowerCase())) return models;
    }
  }
  return [];
}
