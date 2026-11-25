/**
 * lib/marketplace/categoryAttributeRegistry.ts
 *
 * Canonical Category Attribute Engine for Ghuba & SalesmanPro.
 * - Single source of truth for category-specific attributes, inheritance,
 *   validation, Prisma column mapping, and listing completeness scoring.
 * - Client-safe (zero server/Prisma imports) so Web UI, Backend APIs, and
 *   Flutter schema DTOs share identical definitions and rules.
 */

import type {
  CategoryAttributeDefinition,
  CategorySchemaDefinition,
  ListingCompletenessResult,
  ListingCompletenessSection,
} from "./categoryAttributeTypes";

export * from "./categoryAttributeTypes";
export * from "./brandModelCatalog";

const CURRENT_YEAR = new Date().getFullYear() + 1;

export const CATEGORY_ATTRIBUTE_REGISTRY: Record<string, CategorySchemaDefinition> = {
  vehicles: {
    key: "vehicles",
    name: "Vehicles",
    aliases: [
      "vehicle", "vehicles", "car", "cars", "automotive", "motors", "autos",
      "motorcycle", "motorcycles", "bike", "bikes", "truck", "trucks",
      "bus", "buses", "commercial vehicles", "construction vehicles", "electric vehicles",
    ],
    supportsBrand: true,
    supportsCondition: true,
    supportsLocation: true,
    supportsDelivery: false,
    attributes: [
      {
        key: "make",
        label: "Make / Brand",
        type: "select",
        required: true,
        quickAdd: true,
        allowCustom: true,
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "column",
        columnName: "make",
        options: [
          "Toyota", "Nissan", "Mercedes-Benz", "BMW", "Subaru", "Honda", "Mazda",
          "Volkswagen", "Land Rover", "Mitsubishi", "Ford", "Audi", "Hyundai",
          "Kia", "Suzuki", "Isuzu", "Peugeot", "Volvo", "Lexus",
          "Bajaj", "TVS", "Yamaha", "Haojue", "Sinotruk", "Foton",
        ],
      },
      {
        key: "model",
        label: "Model",
        type: "select",
        required: true,
        quickAdd: true,
        allowCustom: true,
        dependentOn: "make",
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "column",
        columnName: "model",
        placeholder: "e.g. Harrier, Forester, Boxer BM150",
      },
      {
        key: "year",
        label: "Year of Manufacture",
        type: "number",
        required: true,
        quickAdd: true,
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "year",
        validation: { min: 1960, max: CURRENT_YEAR },
        placeholder: "e.g. 2019",
      },
      {
        key: "condition",
        label: "Condition",
        type: "select",
        required: true,
        quickAdd: true,
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "column",
        columnName: "condition",
        options: ["Brand New", "Foreign Used", "Local Used", "Refurbished"],
      },
      {
        key: "transmission",
        label: "Transmission",
        type: "select",
        required: true,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "column",
        columnName: "transmission",
        excludeSubcategories: ["motorcycle", "bike"],
        options: ["Automatic", "Manual", "CVT", "Semi-Automatic"],
      },
      {
        key: "fuelType",
        label: "Fuel Type",
        type: "select",
        required: true,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "column",
        columnName: "fuelType",
        options: ["Petrol", "Diesel", "Hybrid", "Electric", "Plug-in Hybrid"],
      },
      {
        key: "mileage",
        label: "Mileage",
        type: "measurement",
        required: false,
        quickAdd: true,
        unit: "km",
        units: ["km", "miles"],
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 70,
        storageTarget: "column",
        columnName: "mileage",
        placeholder: "e.g. 45000 km",
      },
      {
        key: "engineSize",
        label: "Engine Capacity (L / cc)",
        type: "decimal",
        required: false,
        quickAdd: false,
        unit: "L",
        showOnDetailPage: true,
        sortOrder: 80,
        storageTarget: "column",
        columnName: "engineSize",
        validation: { min: 0.05, max: 20 },
        placeholder: "e.g. 2.0",
      },
      {
        key: "type",
        label: "Body Type",
        type: "select",
        required: false,
        quickAdd: false,
        filterable: true,
        showOnDetailPage: true,
        sortOrder: 90,
        storageTarget: "column",
        columnName: "type",
        excludeSubcategories: ["motorcycle", "bike"],
        options: [
          "SUV", "Sedan", "Hatchback", "Pickup", "Station Wagon",
          "Van / Minivan", "Coupe", "Convertible", "Truck", "Bus",
        ],
      },
      {
        key: "drivetrain",
        label: "Drivetrain",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 100,
        storageTarget: "column",
        columnName: "drivetrain",
        excludeSubcategories: ["motorcycle", "bike"],
        options: ["FWD", "RWD", "AWD", "4WD"],
      },
      {
        key: "trim",
        label: "Trim / Grade",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 110,
        storageTarget: "column",
        columnName: "trim",
        placeholder: "e.g. Elegance, TX-L, S-Line",
      },
      {
        key: "color",
        label: "Exterior Colour",
        type: "select",
        required: false,
        quickAdd: false,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 120,
        storageTarget: "column",
        columnName: "color",
        options: ["White", "Black", "Silver", "Grey", "Pearl White", "Blue", "Red", "Green", "Beige", "Brown"],
      },
      {
        key: "doors",
        label: "Number of Doors",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 130,
        storageTarget: "categoryAttributes",
        excludeSubcategories: ["motorcycle", "bike"],
        options: ["2", "3", "4", "5"],
      },
      {
        key: "seatingCapacity",
        label: "Seating Capacity",
        type: "number",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 140,
        storageTarget: "categoryAttributes",
        validation: { min: 1, max: 70 },
      },
      {
        key: "registrationYear",
        label: "Registration Year",
        type: "number",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 150,
        storageTarget: "categoryAttributes",
        validation: { min: 1960, max: CURRENT_YEAR },
      },
      {
        key: "importStatus",
        label: "Import / Origin Status",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 160,
        storageTarget: "categoryAttributes",
        options: ["Kenyan Registered", "Fresh Import (Duty Paid)", "Duty Free / Diplomatic", "Unregistered"],
      },
      {
        key: "logbookStatus",
        label: "Logbook / Registration Status",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 170,
        storageTarget: "column",
        columnName: "logbookStatus",
        options: ["Original Available", "Bank / Financed", "Import Documents Ready", "Pending"],
      },
      {
        key: "serviceHistory",
        label: "Service History",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 180,
        storageTarget: "column",
        columnName: "serviceHistory",
        options: ["Full Dealer History", "Partial Service History", "None"],
      },
      {
        key: "previousOwners",
        label: "Previous Owners",
        type: "number",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 190,
        storageTarget: "column",
        columnName: "previousOwners",
        validation: { min: 0, max: 20 },
      },
      {
        key: "vin",
        label: "VIN / Chassis Number",
        description: "Kept private for verification; not displayed publicly.",
        type: "text",
        required: false,
        quickAdd: false,
        isPrivate: true,
        showOnListingCard: false,
        showOnDetailPage: false,
        sortOrder: 200,
        storageTarget: "column",
        columnName: "vin",
      },
      {
        key: "negotiable",
        label: "Price Negotiable",
        type: "boolean",
        required: false,
        quickAdd: false,
        defaultValue: false,
        showOnDetailPage: true,
        sortOrder: 210,
        storageTarget: "column",
        columnName: "negotiable",
      },
      {
        key: "financingAvailable",
        label: "Bank / Asset Financing Available",
        type: "boolean",
        required: false,
        quickAdd: false,
        defaultValue: false,
        showOnDetailPage: true,
        sortOrder: 220,
        storageTarget: "column",
        columnName: "financingAvailable",
      },
      {
        key: "tradeIn",
        label: "Trade-In Accepted",
        type: "boolean",
        required: false,
        quickAdd: false,
        defaultValue: false,
        showOnDetailPage: true,
        sortOrder: 230,
        storageTarget: "column",
        columnName: "tradeIn",
      },
    ],
  },

  property: {
    key: "property",
    name: "Property & Real Estate",
    aliases: [
      "property", "real estate", "real-estate", "houses", "apartments",
      "land", "commercial", "vacation rentals", "warehouses", "offices",
      "hostels", "gated communities", "serviced apartments", "shops", "farms",
    ],
    supportsBrand: false,
    supportsCondition: false,
    supportsLocation: true,
    supportsDelivery: false,
    attributes: [
      {
        key: "listingTransactionType",
        label: "Listing Purpose",
        type: "select",
        required: true,
        quickAdd: true,
        defaultValue: "SALE",
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "column",
        columnName: "listingTransactionType",
        options: ["SALE", "RENT", "LEASE"],
      },
      {
        key: "propertyCategoryType",
        label: "Property Type",
        type: "select",
        required: true,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "categoryAttributes",
        options: [
          "Apartment", "House / Villa", "Townhouse", "Bedsitter / Studio",
          "Commercial Space / Shop", "Office", "Warehouse", "Land / Plot", "Farm",
        ],
      },
      {
        key: "bedroomsCount",
        label: "Bedrooms",
        type: "select",
        required: false,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "categoryAttributes",
        excludeSubcategories: ["land", "plot", "warehouse", "office"],
        options: ["Studio / Bedsitter", "1", "2", "3", "4", "5", "6+"],
      },
      {
        key: "bathrooms",
        label: "Bathrooms",
        type: "select",
        required: false,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "column",
        columnName: "bathrooms",
        excludeSubcategories: ["land", "plot"],
        options: ["1", "2", "3", "4", "5+"],
      },
      {
        key: "area",
        label: "Floor Area / Land Size",
        type: "measurement",
        required: false,
        quickAdd: true,
        unit: "sqft",
        units: ["sqft", "sqm", "acres", "hectares", "50x100"],
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "column",
        columnName: "area",
        placeholder: "e.g. 1,500 sqft or 1/8 Acre",
      },
      {
        key: "locationName",
        label: "Property Location / Estate",
        type: "text",
        required: true,
        quickAdd: true,
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "column",
        columnName: "locationName",
        placeholder: "e.g. Kilimani, Nairobi",
      },
      {
        key: "furnishing",
        label: "Furnishing",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 70,
        storageTarget: "categoryAttributes",
        excludeSubcategories: ["land", "plot"],
        options: ["Unfurnished", "Semi-Furnished", "Fully Furnished"],
      },
      {
        key: "tenure",
        label: "Property Tenure / Title",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 80,
        storageTarget: "categoryAttributes",
        options: ["Freehold Title", "Leasehold", "Sectional Title", "Allotment Letter"],
      },
      {
        key: "parkingSpaces",
        label: "Parking Spaces",
        type: "number",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 90,
        storageTarget: "categoryAttributes",
        validation: { min: 0, max: 100 },
      },
      {
        key: "developmentStatus",
        label: "Development Status",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 100,
        storageTarget: "categoryAttributes",
        options: ["Ready to Move In", "Under Construction", "Off-Plan", "Renovated"],
      },
      {
        key: "amenities",
        label: "Amenities",
        type: "multiselect",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 110,
        storageTarget: "column",
        columnName: "amenities",
        options: [
          "24/7 Security / CCTV", "Backup Generator", "Borehole Water",
          "Swimming Pool", "Gym", "Elevator / Lift", "DSQ", "Balcony", "Fibre Ready",
        ],
      },
      {
        key: "leaseDuration",
        label: "Minimum Lease / Rental Period",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 120,
        storageTarget: "duration",
        columnName: "duration",
        placeholder: "e.g. 12 months, Daily",
      },
    ],
  },

  electronics: {
    key: "electronics",
    name: "Electronics",
    aliases: [
      "electronics", "electronic", "phones", "smartphones", "mobile phones",
      "laptops", "computers", "tablets", "televisions", "tvs", "cameras",
      "audio", "audio systems", "gaming consoles", "wearables", "home appliances",
    ],
    supportsBrand: true,
    supportsCondition: true,
    supportsLocation: true,
    supportsDelivery: true,
    attributes: [
      {
        key: "brand",
        label: "Brand",
        type: "select",
        required: true,
        quickAdd: true,
        allowCustom: true,
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "column",
        columnName: "brand",
        options: [
          "Apple", "Samsung", "HP", "Dell", "Lenovo", "Tecno", "Infinix",
          "Xiaomi", "Oppo", "Huawei", "Google", "Sony", "LG", "Hisense", "JBL", "Anker",
        ],
      },
      {
        key: "model",
        label: "Model",
        type: "select",
        required: true,
        quickAdd: true,
        allowCustom: true,
        dependentOn: "brand",
        searchable: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "column",
        columnName: "model",
        placeholder: "e.g. iPhone 15 Pro, EliteBook 840",
      },
      {
        key: "condition",
        label: "Condition",
        type: "select",
        required: true,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "condition",
        options: ["Brand New", "Open Box", "Refurbished", "Used - Like New", "Used - Good"],
      },
      {
        key: "storage",
        label: "Storage Capacity",
        type: "select",
        required: false,
        quickAdd: true,
        allowCustom: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "categoryAttributes",
        options: ["32GB", "64GB", "128GB", "256GB", "512GB", "1TB", "2TB"],
      },
      {
        key: "ram",
        label: "RAM / Memory",
        type: "select",
        required: false,
        quickAdd: true,
        allowCustom: true,
        filterable: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
        options: ["2GB", "4GB", "6GB", "8GB", "12GB", "16GB", "32GB", "64GB"],
      },
      {
        key: "processor",
        label: "Processor / Chipset",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. Apple M3, Intel Core i7 13th Gen, Snapdragon 8 Gen 3",
      },
      {
        key: "screenSize",
        label: "Screen Size",
        type: "measurement",
        required: false,
        quickAdd: false,
        unit: "inches",
        units: ["inches"],
        showOnDetailPage: true,
        sortOrder: 70,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. 6.7 inches, 15.6 inches, 55 inches",
      },
      {
        key: "operatingSystem",
        label: "Operating System",
        type: "select",
        required: false,
        quickAdd: false,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 80,
        storageTarget: "categoryAttributes",
        options: ["Android", "iOS", "Windows 11", "macOS", "Linux", "WebOS / Tizen / Google TV"],
      },
      {
        key: "networkCompatibility",
        label: "Connectivity / Network",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 90,
        storageTarget: "categoryAttributes",
        options: ["5G + Wi-Fi", "4G LTE + Wi-Fi", "Wi-Fi Only", "Bluetooth / Wireless", "Wired"],
      },
      {
        key: "warrantyPeriod",
        label: "Warranty",
        type: "select",
        required: false,
        quickAdd: false,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 100,
        storageTarget: "column",
        columnName: "warrantyPeriod",
        options: ["No Warranty", "3 Months", "6 Months", "1 Year Manufacturer", "2 Years"],
      },
      {
        key: "includedAccessories",
        label: "Included Accessories",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 110,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. Original box, charger, USB-C cable",
      },
    ],
  },

  fashion: {
    key: "fashion",
    name: "Fashion & Footwear",
    aliases: ["fashion", "clothing", "clothes", "shoes", "shoe", "apparel", "watches", "jewelry", "bags"],
    supportsBrand: true,
    supportsCondition: true,
    supportsVariants: true,
    supportsDelivery: true,
    attributes: [
      {
        key: "gender",
        label: "Target / Gender",
        type: "select",
        required: false,
        quickAdd: true,
        filterable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "categoryAttributes",
        options: ["Unisex", "Men", "Women", "Kids / Boys", "Kids / Girls", "Baby"],
      },
      {
        key: "size",
        label: "Available Sizes",
        type: "multiselect",
        required: false,
        quickAdd: true,
        allowCustom: true,
        filterable: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "column",
        columnName: "size",
        options: ["XS", "S", "M", "L", "XL", "XXL", "38", "39", "40", "41", "42", "43", "44", "45"],
      },
      {
        key: "color",
        label: "Available Colours",
        type: "multiselect",
        required: false,
        quickAdd: true,
        allowCustom: true,
        filterable: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "color",
        options: ["Black", "White", "Blue", "Red", "Green", "Beige", "Brown", "Grey", "Multi-Colour"],
      },
      {
        key: "condition",
        label: "Condition",
        type: "select",
        required: true,
        quickAdd: true,
        defaultValue: "Brand New",
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "column",
        columnName: "condition",
        options: ["Brand New", "Pre-Loved / Thrift (Grade A)", "Custom Tailored"],
      },
      {
        key: "material",
        label: "Material",
        type: "multiselect",
        required: false,
        quickAdd: false,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "column",
        columnName: "material",
        options: ["Cotton", "Leather", "Denim", "Polyester", "Linen", "Wool", "Silk", "Canvas", "Synthetic"],
      },
      {
        key: "fit",
        label: "Fit / Style",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "categoryAttributes",
        options: ["Regular Fit", "Slim Fit", "Oversized / Relaxed", "Athletic", "Standard"],
      },
      {
        key: "careInstructions",
        label: "Care Instructions",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 70,
        storageTarget: "column",
        columnName: "careInstructions",
      },
    ],
  },

  agriculture: {
    key: "agriculture",
    name: "Agriculture & Groceries",
    aliases: ["agriculture", "agrovet", "farm", "farming", "livestock", "groceries", "food", "produce"],
    supportsBrand: false,
    supportsCondition: false,
    supportsLocation: true,
    supportsDelivery: true,
    attributes: [
      {
        key: "produceType",
        label: "Produce / Agro Category",
        type: "select",
        required: true,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "categoryAttributes",
        options: ["Fresh Crops / Produce", "Grains & Cereals", "Livestock / Poultry", "Seeds & Seedlings", "Fertilizer / Agrovet", "Farm Equipment"],
      },
      {
        key: "variety",
        label: "Variety / Breed",
        type: "text",
        required: false,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. Hass Avocado, Friesian Dairy Cow, Improved Kienyeji",
      },
      {
        key: "unit",
        label: "Unit of Sale",
        type: "select",
        required: true,
        quickAdd: true,
        allowCustom: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "categoryAttributes",
        options: ["kg", "90kg Bag", "50kg Bag", "Crate", "Litre", "Tray", "Piece / Head"],
      },
      {
        key: "grade",
        label: "Quality Grade",
        type: "select",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "categoryAttributes",
        options: ["Export Grade / Grade A", "Grade B", "Organic Certified", "Standard"],
      },
      {
        key: "harvestPeriod",
        label: "Harvest / Availability Period",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. Fresh Harvest / Year-round",
      },
      {
        key: "locationName",
        label: "Farm / Origin Location",
        type: "text",
        required: false,
        quickAdd: true,
        searchable: true,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "column",
        columnName: "locationName",
        placeholder: "e.g. Murang'a, Eldoret, Nakuru",
      },
    ],
  },

  furniture: {
    key: "furniture",
    name: "Furniture & Household",
    aliases: ["furniture", "decor", "home", "home & garden", "household", "kitchenware", "bedding"],
    supportsBrand: true,
    supportsCondition: true,
    supportsDelivery: true,
    attributes: [
      {
        key: "condition",
        label: "Condition",
        type: "select",
        required: true,
        quickAdd: true,
        defaultValue: "Brand New",
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "column",
        columnName: "condition",
        options: ["Brand New", "Custom Made", "Ex-UK / Refurbished", "Used - Good"],
      },
      {
        key: "material",
        label: "Primary Material",
        type: "multiselect",
        required: false,
        quickAdd: true,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "column",
        columnName: "material",
        options: ["Solid Wood / Mahogany / Oak", "MDF / Engineered Wood", "Metal / Steel", "Velvet / Fabric", "Leather", "Glass", "Rattan"],
      },
      {
        key: "dimensions",
        label: "Dimensions (L × W × H)",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "dimensions",
        placeholder: "e.g. 200 × 90 × 75 cm",
      },
      {
        key: "color",
        label: "Colour / Finish",
        type: "multiselect",
        required: false,
        quickAdd: false,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "column",
        columnName: "color",
        options: ["Walnut", "Oak", "White", "Black", "Grey", "Beige", "Navy", "Emerald"],
      },
      {
        key: "numberOfPieces",
        label: "Number of Pieces",
        type: "number",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
        validation: { min: 1, max: 100 },
      },
      {
        key: "assemblyRequired",
        label: "Assembly Required",
        type: "boolean",
        required: false,
        quickAdd: false,
        defaultValue: false,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "categoryAttributes",
      },
    ],
  },

  industrial: {
    key: "industrial",
    name: "Industrial Equipment & Hardware",
    aliases: ["industrial", "hardware", "tools", "machinery", "equipment", "construction"],
    supportsBrand: true,
    supportsCondition: true,
    supportsDelivery: true,
    attributes: [
      {
        key: "brand",
        label: "Manufacturer / Brand",
        type: "text",
        required: true,
        quickAdd: true,
        searchable: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "column",
        columnName: "brand",
        placeholder: "e.g. Bosch, Makita, Caterpillar, Perkins",
      },
      {
        key: "model",
        label: "Model / Part Number",
        type: "text",
        required: false,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "column",
        columnName: "model",
      },
      {
        key: "condition",
        label: "Condition",
        type: "select",
        required: true,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "condition",
        options: ["Brand New", "Refurbished", "Used - Working", "For Parts"],
      },
      {
        key: "powerRating",
        label: "Power Rating / Voltage",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. 5kVA, 240V / 3-Phase, 1500W",
      },
      {
        key: "capacity",
        label: "Operating Capacity",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
        placeholder: "e.g. 500 kg/hr, 200L",
      },
      {
        key: "warrantyPeriod",
        label: "Warranty",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "column",
        columnName: "warrantyPeriod",
      },
    ],
  },

  services: {
    key: "services",
    name: "Services",
    aliases: ["service", "services", "consultancy", "repairs", "cleaning", "beauty services", "photography"],
    supportsBrand: false,
    supportsCondition: false,
    supportsLocation: true,
    supportsDelivery: false,
    attributes: [
      {
        key: "deliveryMethod",
        label: "Service Delivery Method",
        type: "select",
        required: true,
        quickAdd: true,
        defaultValue: "On-site",
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "column",
        columnName: "deliveryMethod",
        options: ["On-site (Client Location)", "At Provider Premises", "Remote / Online", "Hybrid"],
      },
      {
        key: "pricingMethod",
        label: "Pricing Model",
        type: "select",
        required: true,
        quickAdd: true,
        defaultValue: "Fixed Package",
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "categoryAttributes",
        options: ["Fixed Package", "Hourly Rate", "Daily Rate", "Per Session", "Custom Quote"],
      },
      {
        key: "duration",
        label: "Typical Duration",
        type: "text",
        required: false,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "duration",
        placeholder: "e.g. 2 hours, 1 day",
      },
      {
        key: "locationName",
        label: "Service Area / City",
        type: "text",
        required: false,
        quickAdd: true,
        searchable: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "column",
        columnName: "locationName",
        placeholder: "e.g. Nairobi & Kiambu, Nationwide Remote",
      },
      {
        key: "bookingRequired",
        label: "Advance Booking Required",
        type: "boolean",
        required: false,
        quickAdd: false,
        defaultValue: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
      },
      {
        key: "qualifications",
        label: "Certifications / Experience",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "categoryAttributes",
      },
    ],
  },

  courses: {
    key: "courses",
    name: "Courses & Education",
    aliases: ["courses", "course", "education", "training", "books", "school", "tutoring", "lms"],
    supportsBrand: false,
    supportsCondition: false,
    supportsLocation: false,
    supportsDelivery: false,
    attributes: [
      {
        key: "learningFormat",
        label: "Learning Format",
        type: "select",
        required: true,
        quickAdd: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "categoryAttributes",
        options: ["Self-Paced Online", "Live Online Cohort", "In-Person / Campus", "Hybrid", "Book / Digital Guide"],
      },
      {
        key: "educationLevel",
        label: "Level",
        type: "select",
        required: false,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "categoryAttributes",
        options: ["Beginner", "Intermediate", "Advanced", "All Levels", "Primary / Secondary", "Professional"],
      },
      {
        key: "duration",
        label: "Duration",
        type: "text",
        required: false,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "duration",
        placeholder: "e.g. 6 weeks, 12 hours",
      },
      {
        key: "instructor",
        label: "Instructor / Institution",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "categoryAttributes",
      },
      {
        key: "certification",
        label: "Certificate Included",
        type: "boolean",
        required: false,
        quickAdd: false,
        defaultValue: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
      },
      {
        key: "author",
        label: "Author (for Books)",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 60,
        storageTarget: "column",
        columnName: "author",
      },
      {
        key: "isbn",
        label: "ISBN (for Books)",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 70,
        storageTarget: "column",
        columnName: "isbn",
      },
    ],
  },

  events: {
    key: "events",
    name: "Events & Ticketing",
    aliases: ["events", "event", "tickets", "ticketing", "concerts", "conferences"],
    supportsBrand: false,
    supportsCondition: false,
    supportsLocation: true,
    supportsDelivery: false,
    attributes: [
      {
        key: "eventType",
        label: "Event Type",
        type: "select",
        required: true,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "categoryAttributes",
        options: ["Concert / Festival", "Conference / Summit", "Workshop", "Sports", "Networking", "Exhibition"],
      },
      {
        key: "locationName",
        label: "Venue & City",
        type: "text",
        required: true,
        quickAdd: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "column",
        columnName: "locationName",
        placeholder: "e.g. KICC, Nairobi",
      },
      {
        key: "eventDate",
        label: "Event Date",
        type: "date",
        required: true,
        quickAdd: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "categoryAttributes",
      },
      {
        key: "ticketType",
        label: "Ticket Tier",
        type: "select",
        required: false,
        quickAdd: true,
        allowCustom: true,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "categoryAttributes",
        options: ["Regular / General", "Early Bird", "VIP", "VVIP", "Group Pass"],
      },
      {
        key: "organizer",
        label: "Organizer",
        type: "text",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "categoryAttributes",
      },
    ],
  },

  rentals: {
    key: "rentals",
    name: "Rentals & Accommodation",
    aliases: ["rentals", "rental", "accommodation", "car hire", "equipment rental", "bnb", "airbnb"],
    supportsBrand: false,
    supportsCondition: false,
    supportsLocation: true,
    supportsDelivery: false,
    attributes: [
      {
        key: "rentalType",
        label: "Rental Type",
        type: "select",
        required: true,
        quickAdd: true,
        showOnDetailPage: true,
        sortOrder: 10,
        storageTarget: "categoryAttributes",
        options: ["Short-Stay / BnB", "Vehicle / Car Hire", "Event Space", "Equipment / Gear", "Long-Term Rental"],
      },
      {
        key: "pricingPeriod",
        label: "Pricing Period",
        type: "select",
        required: true,
        quickAdd: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 20,
        storageTarget: "duration",
        columnName: "duration",
        options: ["Per Hour", "Per Day", "Per Night", "Per Week", "Per Month"],
      },
      {
        key: "capacity",
        label: "Guest / Unit Capacity",
        type: "number",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 30,
        storageTarget: "column",
        columnName: "totalCapacity",
        validation: { min: 1, max: 5000 },
      },
      {
        key: "deposit",
        label: "Security Deposit (KES)",
        type: "currency",
        required: false,
        quickAdd: false,
        showOnDetailPage: true,
        sortOrder: 40,
        storageTarget: "categoryAttributes",
        validation: { min: 0 },
      },
      {
        key: "locationName",
        label: "Pickup / Property Location",
        type: "text",
        required: true,
        quickAdd: true,
        showOnListingCard: true,
        showOnDetailPage: true,
        sortOrder: 50,
        storageTarget: "column",
        columnName: "locationName",
      },
    ],
  },
};

/**
 * Resolves the canonical schema key for a category or subcategory string.
 */
export function resolveCanonicalCategoryKey(
  categoryName?: string | null,
  subCategoryName?: string | null
): string | null {
  const candidates = [subCategoryName, categoryName]
    .map((s) => (s || "").trim().toLowerCase())
    .filter(Boolean);

  for (const cand of candidates) {
    for (const [key, schema] of Object.entries(CATEGORY_ATTRIBUTE_REGISTRY)) {
      if (schema.key === cand || schema.name.toLowerCase() === cand) return key;
      if (schema.aliases.some((alias) => cand === alias || cand.includes(alias))) {
        return key;
      }
    }
  }
  return null;
}

/**
 * Returns active, sorted attribute definitions for a category + optional subcategory,
 * merging any custom admin-defined attributes stored on ProductCategory.attributes.
 */
export function resolveCategoryAttributes(
  categoryName?: string | null,
  subCategoryName?: string | null,
  dbAttributes?: unknown
): CategoryAttributeDefinition[] {
  const key = resolveCanonicalCategoryKey(categoryName, subCategoryName);
  const baseAttrs: CategoryAttributeDefinition[] = key
    ? [...CATEGORY_ATTRIBUTE_REGISTRY[key].attributes]
    : [];

  // Merge custom attributes from ProductCategory.attributes if present
  if (Array.isArray(dbAttributes)) {
    const existingKeys = new Set(baseAttrs.map((a) => a.key));
    for (const raw of dbAttributes) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw as Record<string, any>;
      const attrKey = String(obj.key || obj.name || "").trim();
      if (!attrKey || existingKeys.has(attrKey)) continue;
      baseAttrs.push({
        key: attrKey,
        label: String(obj.label || obj.name || attrKey),
        type: (obj.type as any) || "text",
        description: obj.description ? String(obj.description) : undefined,
        required: Boolean(obj.required),
        quickAdd: obj.quickAdd !== false,
        options: Array.isArray(obj.options) ? obj.options.map(String) : undefined,
        unit: obj.unit ? String(obj.unit) : undefined,
        searchable: obj.searchable !== false,
        filterable: Boolean(obj.filterable),
        showOnDetailPage: true,
        sortOrder: typeof obj.sortOrder === "number" ? obj.sortOrder : 500,
        storageTarget: "categoryAttributes",
        active: obj.active !== false,
      });
    }
  }

  const subLower = (subCategoryName || "").trim().toLowerCase();

  return baseAttrs
    .filter((attr) => {
      if (attr.active === false) return false;
      if (subLower && attr.excludeSubcategories?.some((ex) => subLower.includes(ex.toLowerCase()))) {
        return false;
      }
      if (attr.subcategories && attr.subcategories.length > 0) {
        if (!subLower) return false;
        return attr.subcategories.some((inc) => subLower.includes(inc.toLowerCase()));
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Validates submitted attribute values against the category schema and splits them into:
 * - `prismaFields`: dedicated typed columns on Product / marketplaceListings
 * - `categoryAttributes`: structured JSON object for category-specific attributes
 */
export function validateAndSplitListingAttributes(
  categoryName: string | null | undefined,
  subCategoryName: string | null | undefined,
  rawPayload: Record<string, any>,
  options: { strictRequired?: boolean; dbAttributes?: unknown } = {}
): {
  valid: boolean;
  errors: Record<string, string>;
  prismaFields: Record<string, any>;
  categoryAttributes: Record<string, any>;
} {
  const schema = resolveCategoryAttributes(categoryName, subCategoryName, options.dbAttributes);
  const incomingAttrs: Record<string, any> = {
    ...(rawPayload.categoryAttributes && typeof rawPayload.categoryAttributes === "object"
      ? rawPayload.categoryAttributes
      : {}),
  };

  // Merge top-level fields into unified lookup map
  for (const attr of schema) {
    const col = attr.columnName || attr.key;
    if (rawPayload[attr.key] !== undefined && incomingAttrs[attr.key] === undefined) {
      incomingAttrs[attr.key] = rawPayload[attr.key];
    } else if (col !== attr.key && rawPayload[col] !== undefined && incomingAttrs[attr.key] === undefined) {
      incomingAttrs[attr.key] = rawPayload[col];
    }
  }

  const errors: Record<string, string> = {};
  const prismaFields: Record<string, any> = {};
  const categoryAttributes: Record<string, any> = {};

  for (const attr of schema) {
    const rawVal = incomingAttrs[attr.key];
    const isEmpty =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === "string" && rawVal.trim() === "") ||
      (Array.isArray(rawVal) && rawVal.length === 0);

    if (isEmpty) {
      if (options.strictRequired && attr.required) {
        errors[attr.key] = `${attr.label} is required for ${categoryName || "this category"}.`;
      }
      continue;
    }

    let normalizedVal: any = rawVal;
    if (attr.type === "number" || attr.type === "decimal" || attr.type === "currency") {
      const num = attr.type === "number" ? parseInt(String(rawVal), 10) : parseFloat(String(rawVal));
      if (isNaN(num)) {
        errors[attr.key] = `${attr.label} must be a valid number.`;
        continue;
      }
      if (attr.validation?.min !== undefined && num < attr.validation.min) {
        errors[attr.key] = `${attr.label} must be at least ${attr.validation.min}.`;
        continue;
      }
      if (attr.validation?.max !== undefined && num > attr.validation.max) {
        errors[attr.key] = `${attr.label} must be at most ${attr.validation.max}.`;
        continue;
      }
      normalizedVal = num;
    } else if (attr.type === "boolean") {
      normalizedVal = rawVal === true || rawVal === "true" || rawVal === 1;
    } else if (attr.type === "multiselect") {
      normalizedVal = Array.isArray(rawVal)
        ? rawVal.map((v) => String(v).trim()).filter(Boolean)
        : String(rawVal)
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean);
    } else {
      normalizedVal = String(rawVal).trim();
    }

    if (attr.storageTarget === "column") {
      const colName = attr.columnName || attr.key;
      // Some Prisma columns are String[] (color, size, material, amenities)
      if (["color", "size", "material", "amenities"].includes(colName)) {
        prismaFields[colName] = Array.isArray(normalizedVal)
          ? normalizedVal
          : [String(normalizedVal)];
      } else if (colName === "mileage" || colName === "area") {
        prismaFields[colName] = String(normalizedVal);
      } else {
        prismaFields[colName] = normalizedVal;
      }
    } else {
      categoryAttributes[attr.key] = normalizedVal;
    }
  }

  // Preserve any extra custom keys passed in categoryAttributes
  for (const [k, v] of Object.entries(incomingAttrs)) {
    if (v !== undefined && v !== null && v !== "" && !(k in prismaFields) && !(k in categoryAttributes)) {
      const matchesSchemaCol = schema.some((a) => a.key === k || a.columnName === k);
      if (!matchesSchemaCol) {
        categoryAttributes[k] = v;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    prismaFields,
    categoryAttributes,
  };
}

/**
 * Extracts a flat map of attribute values from an existing Product or marketplaceListings record.
 */
export function extractUnifiedAttributesFromRecord(
  record: Record<string, any> | null | undefined
): Record<string, any> {
  if (!record) return {};
  const attrs: Record<string, any> =
    record.categoryAttributes && typeof record.categoryAttributes === "object"
      ? { ...record.categoryAttributes }
      : {};

  const columnKeys = [
    "make", "model", "trim", "type", "year", "mileage", "engineType", "engineSize",
    "horsepower", "torque", "fuelType", "fuelEconomy", "transmission", "drivetrain",
    "vin", "logbookStatus", "serviceHistory", "negotiable", "financingAvailable",
    "tradeIn", "previousOwners", "tireCondition", "accidentalHistory", "condition",
    "color", "size", "material", "dimensions", "author", "publisher", "isbn",
    "fabricComposition", "careInstructions", "energyRating", "warrantyPeriod",
    "area", "bathrooms", "amenities", "locationName", "listingTransactionType",
    "deliveryMethod", "duration", "totalCapacity",
  ];

  for (const col of columnKeys) {
    if (record[col] !== undefined && record[col] !== null && attrs[col] === undefined) {
      if (Array.isArray(record[col]) && record[col].length === 0) continue;
      if (record[col] === "") continue;
      attrs[col] = record[col];
    }
  }
  return attrs;
}

/**
 * Computes listing completeness across 5 seller sections for the permanent UI indicator.
 */
export function computeListingCompleteness(params: {
  name?: string;
  category?: string;
  subCategoryName?: string;
  description?: string;
  price?: number | string;
  quantity?: number | string;
  images?: any[];
  attributes?: Record<string, any>;
  dbAttributes?: unknown;
}): ListingCompletenessResult {
  const attrs = params.attributes || {};
  const schema = resolveCategoryAttributes(params.category, params.subCategoryName, params.dbAttributes);

  // 1. Basic Info
  const basicMissing: string[] = [];
  if (!params.name || params.name.trim().length < 2) basicMissing.push("Title");
  if (!params.category || !params.category.trim()) basicMissing.push("Category");
  if (!params.description || params.description.trim().length < 10) basicMissing.push("Description");
  const basicPercent = Math.round(((3 - basicMissing.length) / 3) * 100);

  // 2. Category Specifications
  const requiredSpecs = schema.filter((a) => a.required);
  const specMissing: string[] = [];
  for (const reqAttr of requiredSpecs) {
    const val = attrs[reqAttr.key] ?? (reqAttr.columnName ? attrs[reqAttr.columnName] : undefined);
    const empty =
      val === undefined ||
      val === null ||
      (typeof val === "string" && val.trim() === "") ||
      (Array.isArray(val) && val.length === 0);
    if (empty) specMissing.push(reqAttr.label);
  }
  const specTotal = requiredSpecs.length || schema.length || 1;
  const specPercent =
    requiredSpecs.length > 0
      ? Math.round(((requiredSpecs.length - specMissing.length) / requiredSpecs.length) * 100)
      : Math.min(100, Math.round((Object.keys(attrs).length / Math.min(3, specTotal)) * 100));

  // 3. Pricing
  const priceNum = Number(params.price || 0);
  const pricingMissing = priceNum > 0 ? [] : ["Selling Price"];
  const pricingPercent = pricingMissing.length === 0 ? 100 : 0;

  // 4. Media
  const imgCount = Array.isArray(params.images) ? params.images.filter(Boolean).length : 0;
  const mediaMissing = imgCount > 0 ? [] : ["At least 1 image"];
  const mediaPercent = imgCount >= 3 ? 100 : imgCount > 0 ? 80 : 0;

  // 5. Marketplace Readiness
  const qtyNum = Number(params.quantity ?? 1);
  const mktMissing: string[] = [];
  if (isNaN(qtyNum) || qtyNum < 0) mktMissing.push("Valid Quantity");
  const mktPercent = mktMissing.length === 0 && specMissing.length === 0 && mediaMissing.length === 0 && pricingMissing.length === 0 ? 100 : 50;

  const sections: ListingCompletenessSection[] = [
    { key: "basic", label: "Basic Info", percent: basicPercent, complete: basicMissing.length === 0, missingFields: basicMissing },
    { key: "specifications", label: "Category Specs", percent: specPercent, complete: specMissing.length === 0, missingFields: specMissing },
    { key: "pricing", label: "Pricing", percent: pricingPercent, complete: pricingMissing.length === 0, missingFields: pricingMissing },
    { key: "media", label: "Media", percent: mediaPercent, complete: mediaMissing.length === 0, missingFields: mediaMissing },
    { key: "marketplace", label: "Marketplace Ready", percent: mktPercent, complete: mktMissing.length === 0 && specMissing.length === 0, missingFields: [...mktMissing, ...specMissing] },
  ];

  const overallPercent = Math.round(sections.reduce((sum, s) => sum + s.percent, 0) / sections.length);
  const missingRequired = [...basicMissing.filter((f) => f !== "Description"), ...specMissing, ...pricingMissing, ...mediaMissing];

  return {
    overallPercent,
    readyToPublish: missingRequired.length === 0,
    sections,
    missingRequired,
  };
}
