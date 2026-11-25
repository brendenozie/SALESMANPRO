import assert from "assert";
import {
  CATEGORY_ATTRIBUTE_REGISTRY,
  resolveCanonicalCategoryKey,
  resolveCategoryAttributes,
  getModelsForBrand,
  validateAndSplitListingAttributes,
  extractUnifiedAttributesFromRecord,
  computeListingCompleteness,
} from "../lib/marketplace/categoryAttributeRegistry";

function run() {
  console.log("Running Ghuba Category Attribute Engine tests...");

  // 1. All 11 core marketplace categories resolve cleanly
  const expectedKeys = [
    "vehicles",
    "property",
    "electronics",
    "fashion",
    "agriculture",
    "furniture",
    "industrial",
    "services",
    "courses",
    "events",
    "rentals",
  ];
  for (const key of expectedKeys) {
    assert(CATEGORY_ATTRIBUTE_REGISTRY[key], `Missing registry key: ${key}`);
    assert(resolveCanonicalCategoryKey(CATEGORY_ATTRIBUTE_REGISTRY[key].name) === key);
  }

  // 2. Dependent Make -> Model catalogue
  const toyotaModels = getModelsForBrand("Toyota", "Vehicles");
  assert(toyotaModels.includes("Harrier") && toyotaModels.includes("Land Cruiser Prado"));
  const appleModels = getModelsForBrand("Apple", "Electronics");
  assert(appleModels.includes("iPhone 15 Pro Max") && appleModels.includes("MacBook Air M3"));

  // 3. Vehicle validation & splitting (Prisma columns vs categoryAttributes)
  const vehicleRes = validateAndSplitListingAttributes(
    "Vehicles",
    "SUV",
    {
      make: "Toyota",
      model: "Harrier",
      year: 2021,
      condition: "Foreign Used",
      transmission: "Automatic",
      fuelType: "Hybrid",
      mileage: "35000 km",
      doors: "5",
      seatingCapacity: 5,
      importStatus: "Fresh Import (Duty Paid)",
      negotiable: true,
    },
    { strictRequired: true }
  );
  assert.strictEqual(vehicleRes.valid, true, `Vehicle validation failed: ${JSON.stringify(vehicleRes.errors)}`);
  assert.strictEqual(vehicleRes.prismaFields.make, "Toyota");
  assert.strictEqual(vehicleRes.prismaFields.model, "Harrier");
  assert.strictEqual(vehicleRes.prismaFields.year, 2021);
  assert.strictEqual(vehicleRes.prismaFields.transmission, "Automatic");
  assert.strictEqual(vehicleRes.prismaFields.fuelType, "Hybrid");
  assert.strictEqual(vehicleRes.prismaFields.negotiable, true);
  assert.strictEqual(vehicleRes.categoryAttributes.doors, "5");
  assert.strictEqual(vehicleRes.categoryAttributes.seatingCapacity, 5);

  // 4. Motorcycle subcategory excludes car-only fields (transmission, doors, bodyType)
  const motoAttrs = resolveCategoryAttributes("Vehicles", "Motorcycles");
  assert(!motoAttrs.some((a) => a.key === "doors"), "Motorcycle should not include doors");
  assert(!motoAttrs.some((a) => a.key === "transmission"), "Motorcycle should not include car transmission");

  // 5. Missing required vehicle fields rejected in strict mode
  const invalidVehicle = validateAndSplitListingAttributes(
    "Vehicles",
    "Cars",
    { make: "Toyota" },
    { strictRequired: true }
  );
  assert.strictEqual(invalidVehicle.valid, false);
  assert(invalidVehicle.errors.model && invalidVehicle.errors.year);

  // 6. Electronics validation & extraction
  const elecRes = validateAndSplitListingAttributes(
    "Electronics",
    "Smartphones",
    {
      brand: "Samsung",
      model: "Galaxy S24 Ultra",
      condition: "Brand New",
      storage: "256GB",
      ram: "12GB",
      warrantyPeriod: "1 Year Manufacturer",
    },
    { strictRequired: true }
  );
  assert.strictEqual(elecRes.valid, true);
  assert.strictEqual(elecRes.prismaFields.brand, "Samsung");
  assert.strictEqual(elecRes.prismaFields.model, "Galaxy S24 Ultra");
  assert.strictEqual(elecRes.prismaFields.warrantyPeriod, "1 Year Manufacturer");
  assert.strictEqual(elecRes.categoryAttributes.storage, "256GB");
  assert.strictEqual(elecRes.categoryAttributes.ram, "12GB");

  // 7. Extract unified attributes from existing DB record
  const extracted = extractUnifiedAttributesFromRecord({
    make: "Subaru",
    model: "Forester",
    year: 2019,
    transmission: "CVT",
    categoryAttributes: { doors: "5", importStatus: "Kenyan Registered" },
  });
  assert.strictEqual(extracted.make, "Subaru");
  assert.strictEqual(extracted.doors, "5");

  // 8. Listing completeness indicator
  const completeness = computeListingCompleteness({
    name: "Toyota Harrier Hybrid",
    category: "Vehicles",
    description: "Clean unit with full service history in Nairobi.",
    price: 3850000,
    quantity: 1,
    images: ["https://cdn.example.com/1.jpg", "https://cdn.example.com/2.jpg", "https://cdn.example.com/3.jpg"],
    attributes: vehicleRes.prismaFields,
  });
  assert.strictEqual(completeness.readyToPublish, true);
  assert.strictEqual(completeness.overallPercent, 100);

  console.log("✅ All Ghuba Category Attribute Engine tests passed!");
}

run();
