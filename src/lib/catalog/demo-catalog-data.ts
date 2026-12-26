export interface DemoCatalogProduct {
  slug: string;
  name: string;
  brand: string;
  model: string;
  categorySlug: string;
  sellingPrice: number;
  originalPrice: number;
  stockQuantity: number;
  warrantyInfo: string;
  description: string;
  specifications: Record<string, string>;
  imageUrl: string;
  imageStatus: "LOCAL_PLACEHOLDER_NEEDS_AUTHORIZED_PHOTO";
}

function make(
  categorySlug: string,
  imageUrl: string,
  brand: string,
  name: string,
  model: string,
  sellingPrice: number,
  originalPrice: number,
  specs: Record<string, string>,
  warrantyInfo = "1 Year Official Brand Warranty"
): DemoCatalogProduct {
  const slug = `demo-${categorySlug}-${brand}-${model}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return {
    slug,
    name,
    brand,
    model,
    categorySlug,
    sellingPrice,
    originalPrice,
    stockQuantity: 10,
    warrantyInfo,
    description: `Sample listing for ${name} (${model}). Illustrative pricing and stock for storefront preview — not available for real payment or order placement.`,
    specifications: specs,
    imageUrl,
    imageStatus: "LOCAL_PLACEHOLDER_NEEDS_AUTHORIZED_PHOTO",
  };
}

/**
 * Exactly 10 realistic demo products per existing merchandise category (12 x 10 = 120).
 * Uses existing local storefront images strictly as safe placeholders until authorized
 * manufacturer/press-kit product photography is uploaded to Cloudinary.
 */
export const DEMO_CATALOG_PRODUCTS: DemoCatalogProduct[] = [
  // 1. Smartphones (10)
  make("smartphones", "/images/hero-smartphone.jpg", "Apple", "Apple iPhone 16 128GB", "A3287", 79900, 82900, { Display: "6.1-inch Super Retina XDR", Chip: "A18", Storage: "128GB" }),
  make("smartphones", "/images/hero-smartphone.jpg", "Apple", "Apple iPhone 15 128GB", "A3090", 64900, 69900, { Display: "6.1-inch OLED", Chip: "A16 Bionic", Storage: "128GB" }),
  make("smartphones", "/images/hero-smartphone.jpg", "Samsung", "Samsung Galaxy S24 FE 5G", "SM-S721B", 59999, 65999, { Display: "6.7-inch AMOLED 120Hz", Chip: "Exynos 2400e", RAM: "8GB" }),
  make("smartphones", "/images/hero-smartphone.jpg", "Samsung", "Samsung Galaxy A55 5G", "SM-A556E", 39999, 42999, { Display: "6.6-inch Super AMOLED", Storage: "128GB", Battery: "5000mAh" }),
  make("smartphones", "/images/hero-smartphone.jpg", "OnePlus", "OnePlus 13R 5G", "CPH2691", 42999, 44999, { Display: "6.78-inch LTPO AMOLED", Chip: "Snapdragon 8 Gen 3", RAM: "12GB" }),
  make("smartphones", "/images/hero-smartphone.jpg", "OnePlus", "OnePlus Nord CE4 5G", "CPH2613", 24999, 26999, { Display: "6.7-inch AMOLED 120Hz", Chip: "Snapdragon 7 Gen 3", Charging: "100W" }),
  make("smartphones", "/images/hero-smartphone.jpg", "Xiaomi", "Redmi Note 14 Pro 5G", "24090RA29I", 24999, 28999, { Display: "6.67-inch AMOLED", Camera: "50MP OIS", Battery: "5500mAh" }),
  make("smartphones", "/images/hero-smartphone.jpg", "Vivo", "Vivo V40 5G", "V2348", 34999, 39999, { Display: "6.78-inch AMOLED", Camera: "50MP ZEISS", Battery: "5500mAh" }),
  make("smartphones", "/images/hero-smartphone.jpg", "OPPO", "OPPO Reno 12 5G", "CPH2625", 32999, 35999, { Display: "6.7-inch OLED 120Hz", RAM: "8GB", Storage: "256GB" }),
  make("smartphones", "/images/hero-smartphone.jpg", "Motorola", "Motorola Edge 50 Fusion", "PB300001IN", 22999, 25999, { Display: "6.7-inch pOLED 144Hz", Chip: "Snapdragon 7s Gen 2", Charging: "68W" }),

  // 2. Mobile Accessories (10)
  make("mobile-accessories", "/images/cat-accessories.jpg", "Samsung", "Samsung SmartTag2", "EI-T5600", 2799, 3499, { Connectivity: "Bluetooth + UWB", Rating: "IP67" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Apple", "Apple AirTag (1 Pack)", "MX532HN/A", 3190, 3490, { Connectivity: "Ultra Wideband", Battery: "Replaceable CR2032" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Portronics", "Portronics Modesk Phone Stand", "POR-122", 299, 599, { Material: "ABS + Silicone", Angle: "Adjustable" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Spigen", "Spigen OneTap Car Mount", "ACP02784", 1899, 2499, { Mount: "Dashboard / Windshield", Feature: "One-Touch Lock" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Portronics", "Portronics Clamp M Car Holder", "POR-1542", 499, 999, { Mount: "Air Vent", Rotation: "360-degree" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Anker", "Anker 620 MagGo Phone Grip", "A25A2", 1999, 2499, { Feature: "Magnetic Stand + Grip", Compatibility: "MagSafe" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "SanDisk", "SanDisk Ultra Dual Drive 128GB", "SDDDC2-128G", 1199, 1799, { Interface: "USB Type-C & USB-A", Speed: "Up to 400MB/s" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Samsung", "Samsung EVO Plus 128GB microSD", "MB-MC128SA", 1099, 1599, { Speed: "U3 A2 160MB/s", Rating: "Water & X-Ray Proof" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "DJI", "DJI Osmo Mobile SE Gimbal", "CP.OS.00000214", 6999, 8999, { Axes: "3-Axis Stabilization", Mount: "Magnetic Clamp" }),
  make("mobile-accessories", "/images/cat-accessories.jpg", "Belkin", "Belkin MagSafe Vent Mount Pro", "WIC002", 2999, 3499, { Feature: "Magnetic Car Mount", Rotation: "Portrait / Landscape" }),

  // 3. Chargers and Cables (10)
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Apple", "Apple 20W USB-C Power Adapter", "MHJD3HN/A", 1699, 1900, { Output: "20W PD", Port: "USB-C" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Samsung", "Samsung 25W Travel Adapter", "EP-T2510N", 1299, 1699, { Output: "25W Super Fast", Port: "USB-C" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Samsung", "Samsung 45W Power Adapter", "EP-T4511", 2999, 3499, { Output: "45W PD 3.0", Cable: "5A USB-C Included" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "OnePlus", "OnePlus SUPERVOOC 80W Adapter", "VCA7JAIN", 1999, 2499, { Output: "80W", Port: "USB-A" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Anker", "Anker Nano II 45W GaN Charger", "A2664", 2499, 3299, { Output: "45W GaN II", Port: "USB-C" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Anker", "Anker 313 30W USB-C Charger", "A2639", 1499, 1999, { Output: "30W PIQ 3.0", Port: "USB-C" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Apple", "Apple 60W USB-C Charge Cable (1m)", "MQKJ3ZM/A", 1799, 1900, { Length: "1m Braided", Rating: "60W" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Belkin", "Belkin BoostCharge USB-C to C 100W", "CAB014", 1299, 1699, { Length: "2m Braided", Rating: "100W PD" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Portronics", "Portronics Konnect L Type-C Cable", "POR-1402", 249, 499, { Length: "1.2m Nylon", Rating: "3A Fast Charge" }),
  make("chargers-and-cables", "/images/cat-accessories.jpg", "Xiaomi", "Xiaomi 33W SonicCharge 2.0", "MDY-11-EP", 999, 1299, { Output: "33W", Cable: "USB-A to C Included" }),

  // 4. Earphones and Headphones (10)
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "Apple", "Apple AirPods Pro (2nd Gen USB-C)", "MTJV3HN/A", 22900, 24900, { Feature: "Active Noise Cancellation", Battery: "Up to 30h" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "Samsung", "Samsung Galaxy Buds3 Pro", "SM-R630", 17999, 19999, { Feature: "Adaptive ANC", Codec: "24-bit Hi-Fi" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "Sony", "Sony WH-1000XM5 Headphones", "WH1000XM5", 29990, 34990, { Type: "Over-Ear ANC", Battery: "30 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "Sony", "Sony WH-CH520 Wireless", "WH-CH520", 3990, 5990, { Type: "On-Ear Bluetooth", Battery: "50 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "OnePlus", "OnePlus Buds 3", "E509A", 5499, 6499, { Feature: "49dB ANC", Battery: "44 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "JBL", "JBL Tune 770NC Headphones", "JBLT770NC", 5999, 9999, { Type: "Over-Ear ANC", Battery: "70 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "JBL", "JBL Wave Beam TWS", "JBLWBEAM", 2499, 4999, { Driver: "8mm Dynamic", Battery: "32 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "boAt", "boAt Airdopes 141 ANC", "AD141ANC", 1299, 4490, { Feature: "32dB ANC", Battery: "42 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "boAt", "boAt Rockerz 255 Pro+", "R255PROPLUS", 999, 3990, { Type: "Neckband", Battery: "60 Hours" }),
  make("earphones-and-headphones", "/images/cat-accessories.jpg", "Realme", "Realme Buds Air 6", "RMA2302", 3299, 5999, { Feature: "50dB ANC", Driver: "12.4mm" }),

  // 5. Power Banks (10)
  make("power-banks", "/images/cat-accessories.jpg", "Xiaomi", "Xiaomi Power Bank 4i 20000mAh", "PB2033ZM", 2199, 3999, { Capacity: "20000mAh", Output: "33W Fast Charge" }),
  make("power-banks", "/images/cat-accessories.jpg", "Xiaomi", "Xiaomi Power Bank 4i 10000mAh", "PB1033ZM", 1299, 2499, { Capacity: "10000mAh", Output: "22.5W" }),
  make("power-banks", "/images/cat-accessories.jpg", "Anker", "Anker PowerCore 10000mAh", "A1229", 1899, 2799, { Capacity: "10000mAh", Output: "20W PD" }),
  make("power-banks", "/images/cat-accessories.jpg", "Anker", "Anker Zolo 20000mAh 30W", "A1681", 2799, 3999, { Capacity: "20000mAh", Output: "30W Built-in Cable" }),
  make("power-banks", "/images/cat-accessories.jpg", "Samsung", "Samsung 10000mAh Battery Pack", "EB-P3400X", 2499, 3499, { Capacity: "10000mAh", Output: "25W PD" }),
  make("power-banks", "/images/cat-accessories.jpg", "Samsung", "Samsung 20000mAh Battery Pack", "EB-P4520", 3999, 4999, { Capacity: "20000mAh", Output: "45W Super Fast" }),
  make("power-banks", "/images/cat-accessories.jpg", "Ambrane", "Ambrane Stylo Pro 20000mAh", "STYLOPRO20K", 1599, 2999, { Capacity: "20000mAh", Output: "20W PD" }),
  make("power-banks", "/images/cat-accessories.jpg", "Ambrane", "Ambrane Aerosync Snap MagSafe", "AEROSYNC10", 1699, 2999, { Capacity: "10000mAh", Feature: "15W Wireless" }),
  make("power-banks", "/images/cat-accessories.jpg", "Belkin", "Belkin BoostCharge 10000mAh", "BPB011", 2499, 3299, { Capacity: "10000mAh", Ports: "1x USB-C, 2x USB-A" }),
  make("power-banks", "/images/cat-accessories.jpg", "URBN", "URBN 20000mAh Nano 22.5W", "UPB2001", 1799, 3999, { Capacity: "20000mAh", Size: "Compact Nano" }),

  // 6. Back Covers (10)
  make("back-covers", "/images/cat-accessories.jpg", "Spigen", "Spigen Liquid Air iPhone 16", "ACS08152", 1499, 1999, { Material: "Flexible TPU", Compatibility: "iPhone 16" }),
  make("back-covers", "/images/cat-accessories.jpg", "Spigen", "Spigen Tough Armor Galaxy S25 Ultra", "ACS08921", 2199, 2999, { Protection: "Dual-Layer Kickstand", Compatibility: "Galaxy S25 Ultra" }),
  make("back-covers", "/images/cat-accessories.jpg", "Spigen", "Spigen Ultra Hybrid OnePlus 13", "ACS09112", 1599, 2199, { Finish: "Clear Anti-Yellow", Compatibility: "OnePlus 13" }),
  make("back-covers", "/images/cat-accessories.jpg", "Apple", "Apple Silicone Case MagSafe iPhone 16", "MA7E4ZM/A", 4900, 4900, { Material: "Soft Silicone", Feature: "MagSafe" }),
  make("back-covers", "/images/cat-accessories.jpg", "Samsung", "Samsung Silicone Case Galaxy S24 FE", "EF-PS721", 1999, 2499, { Material: "Silicone", Compatibility: "Galaxy S24 FE" }),
  make("back-covers", "/images/cat-accessories.jpg", "Ringke", "Ringke Fusion-X Galaxy A55 5G", "RFX-A55", 1399, 1899, { Protection: "Rugged Bumper", Compatibility: "Galaxy A55 5G" }),
  make("back-covers", "/images/cat-accessories.jpg", "Ringke", "Ringke Onyx Pixel 9 Pro", "RNX-P9P", 1299, 1799, { Finish: "Matte Anti-Slip", Compatibility: "Pixel 9 Pro" }),
  make("back-covers", "/images/cat-accessories.jpg", "DailyObjects", "DailyObjects Clear MagSafe Case", "DO-IP16-CLR", 999, 1499, { Feature: "MagSafe Ring", Compatibility: "iPhone 16" }),
  make("back-covers", "/images/cat-accessories.jpg", "Kapaver", "Kapaver Impulse Case Redmi Note 14 Pro", "KPV-RN14P", 799, 1299, { Protection: "Shockproof TPU", Compatibility: "Redmi Note 14 Pro" }),
  make("back-covers", "/images/cat-accessories.jpg", "OnePlus", "OnePlus Sandstone Magnetic Case", "OP13-SND", 1299, 1499, { Finish: "Classic Sandstone", Compatibility: "OnePlus 13" }),

  // 7. Screen Protectors (10)
  make("screen-protectors", "/images/cat-accessories.jpg", "Spigen", "Spigen GlasTR EZ FIT iPhone 16", "AGL07938", 1699, 2499, { Hardness: "9H Tempered", Kit: "Auto-Alignment Tray" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Spigen", "Spigen GlasTR EZ FIT Galaxy S25 Ultra", "AGL08941", 1999, 2799, { Hardness: "9H Tempered", Pack: "2 Pack" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Spigen", "Spigen GlasTR EZ FIT Pixel 9 Pro", "AGL08312", 1699, 2499, { Hardness: "9H Tempered", Feature: "Case Friendly" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Belkin", "Belkin UltraGlass 2 iPhone 16 Pro", "OVA132", 2999, 3499, { Material: "Aluminosilicate", Protection: "2.7x Stronger" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Samsung", "Samsung Anti-Reflecting Film S24 FE", "EF-US721", 1499, 1899, { Finish: "Anti-Reflective", Pack: "2 Pack" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Ringke", "Ringke Easy Slide Galaxy A55", "RES-A55", 999, 1499, { Hardness: "9H Tempered", Tool: "Easy Slide Tray" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "ESR", "ESR Armorite iPhone 16 Pro", "ESR-IP16P-ARM", 1299, 1999, { Hardness: "9H+ Shatterproof", Pack: "3 Pack" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "ESR", "ESR Privacy Glass iPhone 16", "ESR-IP16-PRV", 1399, 2099, { Feature: "28-degree Privacy Filter", Hardness: "9H" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Gear31", "Gear31 Matte Glass OnePlus 13R", "G31-OP13R-MT", 499, 999, { Finish: "Anti-Glare Matte", Hardness: "9H" }),
  make("screen-protectors", "/images/cat-accessories.jpg", "Gear31", "Gear31 9H Glass Redmi Note 14 Pro", "G31-RN14P", 399, 799, { Coverage: "Edge-to-Edge", Hardness: "9H" }),

  // 8. Inverters (10)
  make("inverters", "/images/cat-inverter.jpg", "Luminous", "Luminous Eco Volt Neo 1050", "EVN1050", 6499, 7990, { Capacity: "900VA / 12V", Wave: "Pure Sine Wave" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Luminous", "Luminous Eco Watt Neo 900", "EWN900", 4999, 6490, { Capacity: "800VA / 12V", Wave: "Square Wave" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Luminous", "Luminous Zelio+ 1700", "ZELIO1700", 11499, 13990, { Capacity: "1500VA / 24V", Wave: "Pure Sine Wave" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Microtek", "Microtek UPS SEBz 1100", "SEBZ1100", 5499, 6990, { Capacity: "950VA / 12V", Wave: "Pure Sine Wave" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Microtek", "Microtek UPS 24x7 HB 1125", "HB1125", 4799, 5990, { Capacity: "950VA / 12V", Display: "LED Status" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Microtek", "Microtek Luxe WiFi 1200", "LUXE1200", 8499, 10490, { Capacity: "1000VA / 12V", Feature: "Wi-Fi Monitoring" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Exide", "Exide Star 1050VA Inverter", "ESTAR1050", 6299, 7590, { Capacity: "1050VA / 12V", Wave: "Pure Sine Wave" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Exide", "Exide Magic 875VA Inverter", "EMAGIC875", 4899, 5990, { Capacity: "875VA / 12V", Feature: "ASIC Technology" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "V-Guard", "V-Guard Prime 1150", "PRIME1150", 6799, 8290, { Capacity: "1000VA / 12V", Feature: "Digital DSP" }, "2 Years Warranty"),
  make("inverters", "/images/cat-inverter.jpg", "Livguard", "Livguard LGS1100i Smart Sine", "LGS1100I", 5999, 7490, { Capacity: "900VA / 12V", Wave: "Pure Sine Wave" }, "2 Years Warranty"),

  // 9. Batteries (10)
  make("batteries", "/images/cat-inverter.jpg", "Exide", "Exide InvaMaster 150Ah Tall Tubular", "IMTT1500", 13999, 16500, { Capacity: "150Ah", Type: "Tall Tubular" }, "60 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Exide", "Exide InvaTubular 200Ah", "IT750", 18499, 21990, { Capacity: "200Ah", Type: "Tall Tubular" }, "66 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Luminous", "Luminous Red Charge 150Ah", "RC18000", 13499, 15990, { Capacity: "150Ah", Type: "Tubular" }, "36 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Luminous", "Luminous Inverlast 150Ah", "ILTT18048", 14499, 17490, { Capacity: "150Ah", Type: "Tall Tubular" }, "48 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Luminous", "Luminous Inverlast 200Ah", "ILTT24060", 18999, 22490, { Capacity: "200Ah", Type: "Tall Tubular" }, "60 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Amaron", "Amaron Current 150Ah Tall Tubular", "AR150TT54", 14299, 16990, { Capacity: "150Ah", Type: "Tall Tubular" }, "54 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Amaron", "Amaron Current 200Ah Tall Tubular", "AR200TT54", 18799, 21990, { Capacity: "200Ah", Type: "Tall Tubular" }, "54 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Microtek", "Microtek M-Power 150Ah Tubular", "MTT1500", 12999, 15490, { Capacity: "150Ah", Type: "Tall Tubular" }, "48 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Livguard", "Livguard IT1548TT 150Ah", "IT1548TT", 13299, 15990, { Capacity: "150Ah", Type: "Tall Tubular" }, "48 Months Warranty"),
  make("batteries", "/images/cat-inverter.jpg", "Okaya", "Okaya OPDTT150 150Ah", "OPDTT150", 12799, 15290, { Capacity: "150Ah", Type: "Tall Tubular" }, "48 Months Warranty"),

  // 10. Refrigerators (10)
  make("refrigerators", "/images/cat-fridge.jpg", "Samsung", "Samsung 236L Double Door Inverter", "RT28C3052S8", 24990, 31990, { Capacity: "236L", Type: "Frost-Free 2 Star" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Samsung", "Samsung 183L Single Door", "RR20C1824CR", 15990, 20990, { Capacity: "183L", Rating: "4 Star" }),
  make("refrigerators", "/images/cat-fridge.jpg", "LG", "LG 242L Smart Inverter Double Door", "GL-I292RPZX", 25990, 33990, { Capacity: "242L", Rating: "3 Star Frost-Free" }),
  make("refrigerators", "/images/cat-fridge.jpg", "LG", "LG 185L Direct Cool Single Door", "GL-D201ABEU", 16490, 21990, { Capacity: "185L", Rating: "5 Star" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Whirlpool", "Whirlpool 235L Frost-Free", "NEO-DF258", 23490, 29990, { Capacity: "235L", Feature: "Triple Cooling" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Whirlpool", "Whirlpool 184L Single Door", "205-WDE-CLS", 13490, 17490, { Capacity: "184L", Rating: "2 Star" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Haier", "Haier 240L Double Door Convertible", "HEF-252EGS", 22990, 29990, { Capacity: "240L", Feature: "5-in-1 Convertible" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Haier", "Haier 190L Single Door", "HRD-1904", 14490, 18990, { Capacity: "190L", Rating: "4 Star" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Godrej", "Godrej 223L Frost-Free Inverter", "RF-EON-244B", 20990, 27990, { Capacity: "223L", Rating: "3 Star" }),
  make("refrigerators", "/images/cat-fridge.jpg", "Godrej", "Godrej 180L Single Door", "RD-EDGE-205B", 13990, 17990, { Capacity: "180L", Rating: "4 Star" }),

  // 11. Televisions (10)
  make("televisions", "/images/cat-tv.jpg", "Samsung", "Samsung 43\" Crystal 4K Vivid", "UA43DUE70BKLXL", 30990, 44900, { Size: "43-inch 4K UHD", OS: "Tizen Smart TV" }),
  make("televisions", "/images/cat-tv.jpg", "Samsung", "Samsung 50\" Crystal 4K Pro", "UA50DUE77AKLXL", 42990, 58900, { Size: "50-inch 4K UHD", Audio: "20W Q-Symphony" }),
  make("televisions", "/images/cat-tv.jpg", "LG", "LG 43\" 4K UHD WebOS Smart TV", "43UR7500PSC", 31990, 49990, { Size: "43-inch 4K UHD", OS: "webOS" }),
  make("televisions", "/images/cat-tv.jpg", "LG", "LG 55\" 4K UHD Smart TV", "55UR7500PSC", 44990, 71990, { Size: "55-inch 4K UHD", Processor: "a5 AI Gen6" }),
  make("televisions", "/images/cat-tv.jpg", "Sony", "Sony Bravia 2 43\" 4K Google TV", "K-43S20B", 38990, 59900, { Size: "43-inch 4K UHD", OS: "Google TV" }),
  make("televisions", "/images/cat-tv.jpg", "Sony", "Sony Bravia 2 55\" 4K Google TV", "K-55S25B", 57990, 85900, { Size: "55-inch 4K UHD", Audio: "20W Dolby Audio" }),
  make("televisions", "/images/cat-tv.jpg", "TCL", "TCL 43\" 4K QLED Google TV", "43C655", 26990, 52990, { Size: "43-inch QLED", OS: "Google TV" }),
  make("televisions", "/images/cat-tv.jpg", "TCL", "TCL 55\" 4K QLED Google TV", "55C655", 37990, 79990, { Size: "55-inch QLED", Audio: "Dolby Atmos" }),
  make("televisions", "/images/cat-tv.jpg", "Xiaomi", "Xiaomi Smart TV X 43\" 4K", "L43MA-AUIN", 26999, 42999, { Size: "43-inch 4K UHD", OS: "Google TV" }),
  make("televisions", "/images/cat-tv.jpg", "Xiaomi", "Xiaomi Smart TV A 32\" HD", "L32MA-AIN", 12999, 24999, { Size: "32-inch HD Ready", Audio: "20W Dolby Audio" }),

  // 12. Other Electronics (10)
  make("other-electronics", "/images/cat-accessories.jpg", "Apple", "Apple Watch SE (2nd Gen 40mm)", "MXE73HN/A", 24900, 29900, { Display: "Retina OLED", Feature: "GPS + Crash Detection" }),
  make("other-electronics", "/images/cat-accessories.jpg", "Samsung", "Samsung Galaxy Tab A9+ 11\"", "SM-X210", 18999, 27999, { Display: "11-inch 90Hz", Storage: "128GB Wi-Fi" }),
  make("other-electronics", "/images/cat-accessories.jpg", "Xiaomi", "Redmi Pad SE 11\" 128GB", "23073RPBFG", 13999, 19999, { Display: "11-inch FHD+", Battery: "8000mAh" }),
  make("other-electronics", "/images/cat-accessories.jpg", "JBL", "JBL Flip 6 Bluetooth Speaker", "JBLFLIP6", 9999, 13999, { Rating: "IP67 Waterproof", Battery: "12 Hours" }),
  make("other-electronics", "/images/cat-accessories.jpg", "JBL", "JBL Go 4 Portable Speaker", "JBLGO4", 3999, 5499, { Rating: "IP67", Feature: "Auracast" }),
  make("other-electronics", "/images/cat-accessories.jpg", "boAt", "boAt Stone 620 Bluetooth Speaker", "STONE620", 1699, 3990, { Output: "12W RMS", Battery: "10 Hours" }),
  make("other-electronics", "/images/cat-accessories.jpg", "Noise", "Noise ColorFit Pro 5 Smartwatch", "CFP5", 3499, 8999, { Display: "1.85-inch AMOLED", Feature: "BT Calling" }),
  make("other-electronics", "/images/cat-accessories.jpg", "TP-Link", "TP-Link Archer C6 AC1200 Router", "ARCHERC6", 2299, 4999, { Speed: "1200Mbps Dual Band", Antennas: "4x External" }),
  make("other-electronics", "/images/cat-accessories.jpg", "TP-Link", "TP-Link Tapo C200 Wi-Fi Camera", "TAPOC200", 1899, 3299, { Video: "1080p Pan/Tilt", Feature: "Night Vision" }),
  make("other-electronics", "/images/cat-accessories.jpg", "Amazon", "Amazon Fire TV Stick HD", "B0CQMRKRV5", 4499, 5499, { Video: "Full HD HDR", Remote: "Alexa Voice" }),
];
