import {
  PrismaClient,
  RoleType,
  RepairCategory,
  RepairStatus,
  FulfillmentType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  InventoryTransactionType,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Bujji Cellulars database...");

  const customerRole = await prisma.role.upsert({
    where: { name: RoleType.CUSTOMER },
    update: {},
    create: {
      name: RoleType.CUSTOMER,
      description: "Standard retail customer account",
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: RoleType.ADMIN },
    update: {},
    create: {
      name: RoleType.ADMIN,
      description: "Store administrator with full management permissions",
    },
  });

  const adminHash = await bcrypt.hash("Admin@12345", 10);
  const customerHash = await bcrypt.hash("Customer@12345", 10);

  const adminUser = await prisma.user.upsert({
    where: { email: "tejamanojkumaramara@gmail.com" },
    update: {},
    create: {
      email: "tejamanojkumaramara@gmail.com",
      name: "Teja Manoj (Owner)",
      phone: "+91 98765 43210",
      passwordHash: adminHash,
      roleId: adminRole.id,
    },
  });

  const customerUser = await prisma.user.upsert({
    where: { email: "customer@bujjicellulars.in" },
    update: {},
    create: {
      email: "customer@bujjicellulars.in",
      name: "Karthik Reddy",
      phone: "+91 98480 12345",
      passwordHash: customerHash,
      roleId: customerRole.id,
      customerProfile: {
        create: {
          alternatePhone: "+91 98480 54321",
        },
      },
      addresses: {
        create: {
          label: "Home",
          fullName: "Karthik Reddy",
          phone: "+91 98480 12345",
          addressLine1: "Flat 402, Sri Sai Residency, Madhapur",
          city: "Hyderabad",
          state: "Telangana",
          postalCode: "500081",
          isDefault: true,
        },
      },
    },
  });

  await prisma.storeSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      storeName: "Bujji Cellulars",
      upiId: "bujjicellulars@upi",
      upiDisplayName: "Bujji Cellulars",
      freeDeliveryAbove: 2000,
      standardDeliveryFee: 99,
      storeAddress:
        "Shop 12, Main Road, Electronic Plaza, Hyderabad, Telangana 500001",
      storePhone: "+91 98765 43210",
      storeEmail: "support@bujjicellulars.in",
    },
  });

  const categoryDefs = [
    { name: "Smartphones", slug: "smartphones", description: "Flagship & 5G phones", iconName: "Smartphone", sortOrder: 1 },
    { name: "Mobile Accessories", slug: "mobile-accessories", description: "Stands, mounts & hubs", iconName: "Sparkles", sortOrder: 2 },
    { name: "Chargers and Cables", slug: "chargers-and-cables", description: "GaN adapters & braided USB-C", iconName: "Cable", sortOrder: 3 },
    { name: "Earphones and Headphones", slug: "earphones-and-headphones", description: "ANC buds & studio audio", iconName: "Headphones", sortOrder: 4 },
    { name: "Power Banks", slug: "power-banks", description: "10,000–20,000mAh fast charge", iconName: "Chargers", sortOrder: 5 },
    { name: "Back Covers", slug: "back-covers", description: "MagSafe, silicone & rugged", iconName: "Shield", sortOrder: 6 },
    { name: "Screen Protectors", slug: "screen-protectors", description: "Tempered 9H & privacy glass", iconName: "Earbuds", sortOrder: 7 },
    { name: "Inverters", slug: "inverters", description: "Pure sine wave home UPS", iconName: "Zap", sortOrder: 8 },
    { name: "Batteries", slug: "batteries", description: "Tubular & lithium backup", iconName: "Battery", sortOrder: 9 },
    { name: "Refrigerators", slug: "refrigerators", description: "Convertible & frost-free", iconName: "Refrigerator", sortOrder: 10 },
    { name: "Televisions", slug: "televisions", description: "4K QLED & Google Smart TVs", iconName: "Tv", sortOrder: 11 },
    { name: "Other Electronics", slug: "other-electronics", description: "Smartwatches & home tech", iconName: "Laptops", sortOrder: 12 },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoryDefs) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, sortOrder: cat.sortOrder },
      create: cat,
    });
    categories[cat.slug] = record.id;
  }

  const brandNames = [
    "Apple",
    "Samsung",
    "OnePlus",
    "Google",
    "Xiaomi",
    "Sony",
    "Anker",
    "Spigen",
    "Luminous",
    "Exide",
    "LG",
    "Bujji Gear",
  ];
  const brands: Record<string, string> = {};
  for (const name of brandNames) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const record = await prisma.brand.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
    brands[name] = record.id;
  }

  const productsSeed = [
    {
      name: "iPhone 16 Pro",
      slug: "iphone-16-pro-256gb",
      model: "A3293",
      brand: "Apple",
      categorySlug: "smartphones",
      sellingPrice: 119900,
      originalPrice: 124900,
      warrantyInfo: "1 Year Official Apple India Warranty",
      description:
        "Grade 5 titanium design powered by the A18 Pro chip, 4K 120fps Dolby Vision camera, and Super Retina XDR ProMotion display.",
      specs: {
        Display: "6.3-inch Super Retina XDR OLED (120Hz)",
        Processor: "Apple A18 Pro (3nm)",
        Camera: "48MP Fusion + 48MP Ultra Wide + 5x Telephoto",
        Storage: "256GB NVMe",
        Charging: "USB-C + 25W MagSafe",
      },
      image: "/images/hero-smartphone.jpg",
      isFeatured: true,
      isTrending: true,
      stock: 14,
      variants: [
        { sku: "IP16P-DES-256", name: "256GB / Desert Titanium", colorName: "Desert Titanium", colorHex: "#C5A888", storageOrSpec: "256GB", priceOverride: 119900, stockQuantity: 6 },
        { sku: "IP16P-BLK-256", name: "256GB / Black Titanium", colorName: "Black Titanium", colorHex: "#1F2937", storageOrSpec: "256GB", priceOverride: 119900, stockQuantity: 5 },
        { sku: "IP16P-NAT-512", name: "512GB / Natural Titanium", colorName: "Natural Titanium", colorHex: "#D1D5DB", storageOrSpec: "512GB", priceOverride: 139900, stockQuantity: 3 },
      ],
    },
    {
      name: "Samsung Galaxy S25 Ultra 5G",
      slug: "samsung-galaxy-s25-ultra",
      model: "SM-S938B",
      brand: "Samsung",
      categorySlug: "smartphones",
      sellingPrice: 124999,
      originalPrice: 134999,
      warrantyInfo: "1 Year Official Samsung India Warranty",
      description:
        "Built-in S Pen precision, 200MP ProVisual Engine quad camera, Titanium armor frame, and Galaxy AI productivity features.",
      specs: {
        Display: "6.9-inch QHD+ Dynamic AMOLED 2X",
        Processor: "Snapdragon 8 Elite for Galaxy",
        Camera: "200MP Main + 50MP UW + 50MP 5x + 10MP 3x",
        Battery: "5000mAh with 45W Fast Charge",
      },
      image: "/images/hero-smartphone.jpg",
      isFeatured: true,
      isTrending: true,
      stock: 11,
      variants: [
        { sku: "S25U-BLU-256", name: "256GB / Titanium Silverblue", colorName: "Silverblue", colorHex: "#93C5FD", storageOrSpec: "256GB", priceOverride: 124999, stockQuantity: 6 },
        { sku: "S25U-BLK-512", name: "512GB / Titanium Black", colorName: "Black", colorHex: "#111827", storageOrSpec: "512GB", priceOverride: 136999, stockQuantity: 5 },
      ],
    },
    {
      name: "OnePlus 13 5G",
      slug: "oneplus-13-5g-512gb",
      model: "CPH2653",
      brand: "OnePlus",
      categorySlug: "smartphones",
      sellingPrice: 69999,
      originalPrice: 74999,
      warrantyInfo: "1 Year OnePlus India Manufacturer Warranty",
      description:
        "5th-Gen Hasselblad Camera for Mobile, 6000mAh Silicon NanoStack battery with 100W SUPERVOOC charging, and IP68/IP69 protection.",
      specs: {
        Display: "6.82-inch 2K ProXDR LTPO AMOLED",
        Processor: "Snapdragon 8 Elite",
        Charging: "100W SUPERVOOC + 50W AIRVOOC",
        RAM_Storage: "16GB / 512GB",
      },
      image: "/images/hero-smartphone.jpg",
      isFeatured: false,
      isTrending: true,
      stock: 18,
      variants: [
        { sku: "OP13-OBS-512", name: "512GB / Midnight Ocean", colorName: "Midnight Ocean", colorHex: "#2563EB", storageOrSpec: "512GB", priceOverride: 69999, stockQuantity: 10 },
        { sku: "OP13-BLK-256", name: "256GB / Black Eclipse", colorName: "Black Eclipse", colorHex: "#111827", storageOrSpec: "256GB", priceOverride: 64999, stockQuantity: 8 },
      ],
    },
    {
      name: "Google Pixel 9 Pro",
      slug: "google-pixel-9-pro",
      model: "GEC77",
      brand: "Google",
      categorySlug: "smartphones",
      sellingPrice: 99999,
      originalPrice: 109999,
      warrantyInfo: "1 Year Google India Warranty",
      description:
        "Super Actua LTPO display, Google Tensor G4 with Gemini built-in, and pro-grade triple rear camera with 7 years of OS updates.",
      specs: {
        Display: "6.3-inch Super Actua OLED",
        Processor: "Google Tensor G4 + Titan M2",
        Camera: "50MP Octa PD + 48MP Telephoto + 48MP UW",
        Storage: "256GB",
      },
      image: "/images/hero-smartphone.jpg",
      isFeatured: false,
      isTrending: true,
      stock: 9,
      variants: [
        { sku: "PX9P-OBS-256", name: "256GB / Obsidian", colorName: "Obsidian", colorHex: "#111827", storageOrSpec: "256GB", priceOverride: 99999, stockQuantity: 5 },
        { sku: "PX9P-POR-256", name: "256GB / Porcelain", colorName: "Porcelain", colorHex: "#E5E7EB", storageOrSpec: "256GB", priceOverride: 99999, stockQuantity: 4 },
      ],
    },
    {
      name: "Anker 65W GaN II Dual-Port Charger",
      slug: "bujji-pro-65w-gan-charger",
      model: "A2667",
      brand: "Anker",
      categorySlug: "chargers-and-cables",
      sellingPrice: 2999,
      originalPrice: 3999,
      warrantyInfo: "18 Months Anker Replacement Warranty",
      description:
        "Ultra-compact GaN II fast wall charger supporting simultaneous laptop and smartphone charging via dual USB-C PD 3.0 ports.",
      specs: {
        Output: "65W Max Power Delivery 3.0 + PPS",
        Ports: "2x USB-C, 1x USB-A",
        Protection: "ActiveShield 2.0 temperature monitor",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: true,
      isTrending: false,
      stock: 32,
      variants: [
        { sku: "ANK-65W-WHT", name: "65W / Frost White", colorName: "White", colorHex: "#F8FAFC", storageOrSpec: "65W", priceOverride: 2999, stockQuantity: 20 },
        { sku: "ANK-65W-BLK", name: "65W / Matte Black", colorName: "Black", colorHex: "#111827", storageOrSpec: "65W", priceOverride: 2999, stockQuantity: 12 },
      ],
    },
    {
      name: "Sony WF-C700N ANC Earbuds",
      slug: "sony-wf-c700n-anc-earbuds",
      model: "WF-C700N",
      brand: "Sony",
      categorySlug: "earphones-and-headphones",
      sellingPrice: 7990,
      originalPrice: 9990,
      warrantyInfo: "1 Year Sony India Warranty",
      description:
        "Digital Noise Cancelling wireless earbuds with DSEE upscaling, multipoint Bluetooth connection, and IPX4 splash resistance.",
      specs: {
        Battery: "Up to 15 Hours with ANC (20h off)",
        Audio: "5mm Driver + DSEE",
        Rating: "IPX4 Water Resistant",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: false,
      isTrending: false,
      stock: 19,
      variants: [
        { sku: "SNY-C700-BLK", name: "Standard / Black", colorName: "Black", colorHex: "#111827", storageOrSpec: "ANC", priceOverride: 7990, stockQuantity: 11 },
        { sku: "SNY-C700-WHT", name: "Standard / White", colorName: "White", colorHex: "#F8FAFC", storageOrSpec: "ANC", priceOverride: 7990, stockQuantity: 8 },
      ],
    },
    {
      name: "Xiaomi 20000mAh 50W Power Bank",
      slug: "mi-20000mah-50w-powerbank",
      model: "PB2050SZM",
      brand: "Xiaomi",
      categorySlug: "power-banks",
      sellingPrice: 3499,
      originalPrice: 4499,
      warrantyInfo: "6 Months Xiaomi India Warranty",
      description:
        "High-capacity 20,000mAh triple-port power bank capable of charging laptops, tablets, and smartphones at up to 50W USB-C PD.",
      specs: {
        Capacity: "20,000mAh (74Wh Flight Safe)",
        Output: "50W USB-C + Dual USB-A",
        Mode: "Low-current wearable charging mode",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: false,
      isTrending: false,
      stock: 22,
      variants: [
        { sku: "MI-20K-BLK", name: "20000mAh / Matte Black", colorName: "Black", colorHex: "#111827", storageOrSpec: "50W", priceOverride: 3499, stockQuantity: 22 },
      ],
    },
    {
      name: "Spigen Ultra Hybrid MagSafe Case",
      slug: "spigen-ultra-hybrid-magsafe",
      model: "ACS08245",
      brand: "Spigen",
      categorySlug: "back-covers",
      sellingPrice: 1699,
      originalPrice: 2199,
      warrantyInfo: "6 Months Manufacturing Defect Warranty",
      description:
        "Crystal-clear MagFit protective back cover with military-grade Air Cushion corners and anti-yellowing DuraClear PC back.",
      specs: {
        Material: "TPU Bumper + Polycarbonate Back",
        Compatibility: "MagSafe Magnetic Ring",
        Protection: "1.2mm Raised Bezel",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: false,
      isTrending: false,
      stock: 40,
      variants: [
        { sku: "SPG-MAG-16P", name: "iPhone 16 Pro / Clear Frost", colorName: "Clear", colorHex: "#E2E8F0", storageOrSpec: "MagSafe", priceOverride: 1699, stockQuantity: 25 },
        { sku: "SPG-MAG-S25U", name: "Galaxy S25 Ultra / Matte Black", colorName: "Matte Black", colorHex: "#111827", storageOrSpec: "MagSafe", priceOverride: 1799, stockQuantity: 15 },
      ],
    },
    {
      name: "Bujji Armor 9H Edge-to-Edge Tempered Glass",
      slug: "bujji-armor-9h-tempered-glass",
      model: "BG-9H-PRO",
      brand: "Bujji Gear",
      categorySlug: "screen-protectors",
      sellingPrice: 499,
      originalPrice: 899,
      warrantyInfo: "Free In-Store Alignment Installation",
      description:
        "Aluminosilicate 9H hardness tempered glass with oleophobic anti-fingerprint coating and dust-free alignment applicator.",
      specs: {
        Hardness: "9H Sapphire-Grade Glass",
        Thickness: "0.33mm Ultra-Clear",
        Coating: "Hydrophobic & Oleophobic",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: false,
      isTrending: false,
      stock: 75,
      variants: [
        { sku: "BG-9H-CLR", name: "HD Clear", colorName: "Clear", colorHex: "#F8FAFC", storageOrSpec: "0.33mm", priceOverride: 499, stockQuantity: 50 },
        { sku: "BG-9H-PRV", name: "28° Anti-Spy Privacy", colorName: "Privacy Tint", colorHex: "#1E293B", storageOrSpec: "Privacy", priceOverride: 699, stockQuantity: 25 },
      ],
    },
    {
      name: "Bujji Magnetic Desk Stand & USB-C Hub",
      slug: "bujji-magnetic-desk-stand-hub",
      model: "BG-DOCK-6",
      brand: "Bujji Gear",
      categorySlug: "mobile-accessories",
      sellingPrice: 2499,
      originalPrice: 3299,
      warrantyInfo: "1 Year Replacement Warranty",
      description:
        "CNC aluminum foldable phone & tablet stand paired with a 6-in-1 4K HDMI + 100W PD USB-C hub.",
      specs: {
        Material: "Anodized Aluminum",
        Ports: "HDMI 4K60, 2x USB 3.0, SD/TF, PD 100W",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: false,
      isTrending: false,
      stock: 3, // Low stock example for admin alert!
      variants: [
        { sku: "BG-DOCK-SLV", name: "Space Silver", colorName: "Silver", colorHex: "#CBD5E1", storageOrSpec: "6-in-1", priceOverride: 2499, stockQuantity: 3 },
      ],
    },
    {
      name: "Samsung 55\" 4K QLED Smart TV",
      slug: "samsung-55-4k-qled-smart-tv",
      model: "QA55Q60DAULXL",
      brand: "Samsung",
      categorySlug: "televisions",
      sellingPrice: 54990,
      originalPrice: 69990,
      warrantyInfo: "2 Years Samsung Comprehensive Panel Warranty",
      description:
        "100% Color Volume with Quantum Dot, Quantum Processor Lite 4K, AirSlim bezel-less design, and Tizen Smart Hub.",
      specs: {
        Panel: "55-inch QLED 4K (3840x2160)",
        Audio: "20W Q-Symphony + OTS Lite",
        SmartOS: "Tizen OS with Alexa & AirPlay",
      },
      image: "/images/cat-tv.jpg",
      isFeatured: true,
      isTrending: false,
      stock: 8,
      variants: [
        { sku: "SAM-Q60-55", name: "55 Inch / Titan Gray", colorName: "Titan Gray", colorHex: "#334155", storageOrSpec: "55\"", priceOverride: 54990, stockQuantity: 8 },
      ],
    },
    {
      name: "LG 322L Smart Inverter Frost-Free Refrigerator",
      slug: "lg-322l-smart-inverter-refrigerator",
      model: "GL-S342SPZX",
      brand: "LG",
      categorySlug: "refrigerators",
      sellingPrice: 36490,
      originalPrice: 43990,
      warrantyInfo: "1 Year Product + 10 Years Compressor Warranty",
      description:
        "Convertible double-door refrigerator featuring Door Cooling+, Multi Air Flow, and Smart Diagnosis via ThinQ.",
      specs: {
        Capacity: "322 Liters (3-Star)",
        Compressor: "Smart Inverter Compressor",
        Feature: "Convertible Freezer to Fridge",
      },
      image: "/images/cat-fridge.jpg",
      isFeatured: true,
      isTrending: false,
      stock: 6,
      variants: [
        { sku: "LG-322-STL", name: "322L / Shiny Steel", colorName: "Shiny Steel", colorHex: "#94A3B8", storageOrSpec: "322L", priceOverride: 36490, stockQuantity: 6 },
      ],
    },
    {
      name: "Luminous Zelio+ 1100 Pure Sine Wave Inverter",
      slug: "luminous-zelio-1100-sine-wave-inverter",
      model: "ZELIO+1100",
      brand: "Luminous",
      categorySlug: "inverters",
      sellingPrice: 7490,
      originalPrice: 9200,
      warrantyInfo: "36 Months Luminous On-Site Warranty",
      description:
        "India's most intelligent home UPS with real-time backup time indicator in hours and minutes, bypass switch, and pure sine wave output.",
      specs: {
        Capacity: "900VA / 12V Single Battery",
        Output: "Pure Sine Wave (Safe for Smart TVs)",
        Display: "Smart LED Backup & Charging Timer",
      },
      image: "/images/cat-inverter.jpg",
      isFeatured: true,
      isTrending: false,
      stock: 15,
      variants: [
        { sku: "LUM-Z1100-WHT", name: "900VA / Pearl White", colorName: "Pearl White", colorHex: "#F1F5F9", storageOrSpec: "900VA", priceOverride: 7490, stockQuantity: 15 },
      ],
    },
    {
      name: "Exide InvaTubular 150Ah Tall Battery",
      slug: "exide-inva-tubular-150ah-battery",
      model: "IT500",
      brand: "Exide",
      categorySlug: "batteries",
      sellingPrice: 13990,
      originalPrice: 16500,
      warrantyInfo: "60 Months Exide Warranty (36F + 24P)",
      description:
        "Heavy-duty tall tubular inverter battery engineered with Torr Tubular plates for deep-discharge recovery during long power outages.",
      specs: {
        Capacity: "150Ah @ C20",
        PlateType: "Tall Tubular High-Pressure Cast",
        Maintenance: "Low-Water-Loss Electrolyte",
      },
      image: "/images/cat-inverter.jpg",
      isFeatured: true,
      isTrending: false,
      stock: 12,
      variants: [
        { sku: "EXD-IT500-150", name: "150Ah / Standard", colorName: "White/Red", colorHex: "#EF4444", storageOrSpec: "150Ah", priceOverride: 13990, stockQuantity: 12 },
      ],
    },
    {
      name: "Samsung Galaxy Watch 7 Bluetooth 44mm",
      slug: "samsung-galaxy-watch-7-44mm",
      model: "SM-L310N",
      brand: "Samsung",
      categorySlug: "other-electronics",
      sellingPrice: 28999,
      originalPrice: 32999,
      warrantyInfo: "1 Year Official Samsung India Warranty",
      description:
        "3nm Exynos W1000 processor, Dual-Frequency GPS, BioActive Sensor for Energy Score & sleep apnea insights, and Sapphire Crystal glass.",
      specs: {
        Display: "1.5-inch Super AMOLED Sapphire",
        Sensors: "BioActive HR, ECG, BIA Body Composition",
        Rating: "5ATM + IP68",
      },
      image: "/images/cat-accessories.jpg",
      isFeatured: false,
      isTrending: false,
      stock: 0, // Out-of-stock example for inventory alert!
      variants: [
        { sku: "SAM-GW7-44-GRN", name: "44mm / Green", colorName: "Green", colorHex: "#3F6212", storageOrSpec: "44mm", priceOverride: 28999, stockQuantity: 0 },
      ],
    },
  ];

  for (const p of productsSeed) {
    const existing = await prisma.product.findUnique({ where: { slug: p.slug } });
    if (!existing) {
      const created = await prisma.product.create({
        data: {
          name: p.name,
          slug: p.slug,
          model: p.model,
          description: p.description,
          specifications: p.specs,
          sellingPrice: p.sellingPrice,
          originalPrice: p.originalPrice,
          warrantyInfo: p.warrantyInfo,
          availabilityStatus: p.stock > 0 ? "IN_STOCK" : "OUT_OF_STOCK",
          isFeatured: p.isFeatured,
          isTrending: p.isTrending,
          categoryId: categories[p.categorySlug],
          brandId: brands[p.brand],
          images: {
            create: [{ url: p.image, altText: p.name, sortOrder: 0 }],
          },
          variants: {
            create: p.variants,
          },
          inventory: {
            create: {
              stockQuantity: p.stock,
              lowStockThreshold: 5,
              transactions: {
                create: {
                  type: InventoryTransactionType.STOCK_IN,
                  quantity: p.stock,
                  balanceAfter: p.stock,
                  reason: "Initial catalog seed",
                  actorId: adminUser.id,
                },
              },
            },
          },
          reviews: {
            create: [
              {
                userId: customerUser.id,
                author: "Karthik Reddy",
                rating: 5,
                title: "Genuine sealed unit & quick delivery",
                comment: `Bought the ${p.name} from Bujji Cellulars. Official GST invoice and genuine warranty included.`,
              },
            ],
          },
        },
      });
      console.log(`Seeded product: ${created.name}`);
    }
  }

  const couponsSeed = [
    { code: "BUJJI1500", description: "Flat ₹1,500 off on Flagship orders ₹25,000+", discountType: "FLAT", discountValue: 1500, minOrderValue: 25000 },
    { code: "COVERFREE", description: "Flat ₹399 off on Cover & Accessory orders ₹999+", discountType: "FLAT", discountValue: 399, minOrderValue: 999 },
    { code: "POWER3200", description: "Save ₹3,200 on Inverter & Battery combos ₹18,000+", discountType: "FLAT", discountValue: 3200, minOrderValue: 18000 },
    { code: "WELCOME10", description: "10% off up to ₹1,000 on orders above ₹1,500", discountType: "PERCENT", discountValue: 10, minOrderValue: 1500, maxDiscount: 1000 },
  ];

  for (const coupon of couponsSeed) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: {},
      create: coupon,
    });
  }

  const existingRepair = await prisma.repairBooking.findUnique({
    where: { referenceNumber: "REP-2026-1001" },
  });
  if (!existingRepair) {
    await prisma.repairBooking.create({
      data: {
        referenceNumber: "REP-2026-1001",
        userId: customerUser.id,
        customerName: "Karthik Reddy",
        customerPhone: "+91 98480 12345",
        customerEmail: "customer@bujjicellulars.in",
        mobileBrand: "Apple",
        deviceModel: "iPhone 15 Pro",
        repairCategory: RepairCategory.DISPLAY_REPLACEMENT,
        issueDescription: "Cracked OLED glass near bottom corner, touch still works intermittently.",
        preferredDate: new Date("2026-12-26T11:00:00Z"),
        status: RepairStatus.ESTIMATE_PROVIDED,
        diagnosisNotes: "OLED panel damaged, Face ID flex intact.",
        estimatedCost: 14500,
        statusHistory: {
          create: [
            { status: RepairStatus.BOOKING_RECEIVED, note: "Online booking confirmed", updatedById: adminUser.id },
            { status: RepairStatus.DEVICE_RECEIVED, note: "Device checked in at Hyderabad service desk", updatedById: adminUser.id },
            { status: RepairStatus.DIAGNOSIS_IN_PROGRESS, note: "Display assembly & Face ID sensor tested", updatedById: adminUser.id },
            { status: RepairStatus.ESTIMATE_PROVIDED, note: "Quote shared for OEM display replacement", updatedById: adminUser.id },
          ],
        },
      },
    });
  }

  const existingOrder = await prisma.order.findUnique({
    where: { orderNumber: "BC-2026-1001" },
  });
  if (!existingOrder) {
    const charger = await prisma.product.findUnique({
      where: { slug: "bujji-pro-65w-gan-charger" },
    });
    if (charger) {
      await prisma.order.create({
        data: {
          orderNumber: "BC-2026-1001",
          userId: customerUser.id,
          customerName: "Karthik Reddy",
          customerEmail: "customer@bujjicellulars.in",
          customerPhone: "+91 98480 12345",
          fulfillmentType: FulfillmentType.HOME_DELIVERY,
          shippingAddress: {
            fullName: "Karthik Reddy",
            phone: "+91 98480 12345",
            addressLine1: "Flat 402, Sri Sai Residency, Madhapur",
            city: "Hyderabad",
            state: "Telangana",
            postalCode: "500081",
          },
          status: OrderStatus.PENDING_PAYMENT,
          subtotal: 2999,
          deliveryFee: 0,
          discountAmount: 0,
          totalAmount: 2999,
          items: {
            create: [
              {
                productId: charger.id,
                productName: charger.name,
                variantLabel: "65W / Frost White",
                quantity: 1,
                unitPrice: 2999,
                totalPrice: 2999,
              },
            ],
          },
          payment: {
            create: {
              method: PaymentMethod.UPI_QR,
              status: PaymentStatus.PENDING_VERIFICATION,
              amount: 2999,
              upiReference: "UTR435912883901",
            },
          },
        },
      });
    }
  }

  console.log("Seeding complete!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
