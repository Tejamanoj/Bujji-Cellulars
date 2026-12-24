export interface CatalogSuggestion {
  id: string;
  source: "LOCAL_DB" | "VERIFIED_CATALOG";
  sourceLabel: string;
  categorySlug: string;
  brand: string;
  name: string;
  model: string;
  description: string;
  warrantyInfo: string;
  suggestedPrice?: number;
  specifications: Record<string, string>;
  features: string[];
  colors: string[];
  variants: string[];
  images: string[];
  dimensions?: string;
}

export const CATEGORY_DYNAMIC_FIELDS: Record<
  string,
  { key: string; label: string; placeholder: string }[]
> = {
  smartphones: [
    { key: "RAM", label: "RAM", placeholder: "e.g. 12GB" },
    { key: "Storage", label: "Storage", placeholder: "e.g. 256GB" },
    { key: "Processor", label: "Processor", placeholder: "e.g. Snapdragon 8 Elite" },
    { key: "Display", label: "Display", placeholder: "e.g. 6.2\" AMOLED 120Hz" },
    { key: "Battery", label: "Battery", placeholder: "e.g. 4000mAh / 25W" },
    { key: "Camera", label: "Camera", placeholder: "e.g. 50MP + 12MP + 10MP" },
    { key: "OS", label: "Operating System", placeholder: "e.g. Android 15 / iOS 18" },
    { key: "Colour", label: "Colour", placeholder: "e.g. Titanium Silverblue" },
  ],
  televisions: [
    { key: "Screen Size", label: "Screen Size", placeholder: "e.g. 55 inch" },
    { key: "Resolution", label: "Resolution", placeholder: "e.g. 4K Ultra HD (3840x2160)" },
    { key: "Display Technology", label: "Display Technology", placeholder: "e.g. QLED / Mini LED" },
    { key: "OS", label: "Operating System", placeholder: "e.g. Google TV / Tizen" },
    { key: "Connectivity", label: "Connectivity", placeholder: "e.g. 3x HDMI, 2x USB, Wi-Fi" },
  ],
  refrigerators: [
    { key: "Capacity", label: "Capacity", placeholder: "e.g. 322 Liters" },
    { key: "Door Type", label: "Door Type", placeholder: "e.g. Double Door" },
    { key: "Energy Rating", label: "Energy Rating", placeholder: "e.g. 3 Star" },
    { key: "Compressor", label: "Compressor", placeholder: "e.g. Smart Inverter" },
    { key: "Cooling Technology", label: "Cooling Technology", placeholder: "e.g. Frost-Free Convertible" },
  ],
  inverters: [
    { key: "Power Capacity", label: "Power Capacity", placeholder: "e.g. 900VA / 12V" },
    { key: "Voltage", label: "Voltage", placeholder: "e.g. 230V AC / 12V DC" },
    { key: "Supported Load", label: "Supported Load", placeholder: "e.g. 3 Fans, 4 Lights, 1 TV" },
    { key: "Waveform", label: "Waveform Type", placeholder: "e.g. Pure Sine Wave" },
    { key: "Warranty", label: "Warranty", placeholder: "e.g. 36 Months" },
  ],
  batteries: [
    { key: "Battery Capacity", label: "Battery Capacity", placeholder: "e.g. 150Ah @ C20" },
    { key: "Battery Type", label: "Battery Type", placeholder: "e.g. Tall Tubular" },
    { key: "Voltage", label: "Voltage", placeholder: "e.g. 12V" },
    { key: "Supported Load", label: "Backup Compatibility", placeholder: "e.g. Single Battery Home UPS" },
    { key: "Warranty", label: "Warranty", placeholder: "e.g. 60 Months" },
  ],
  default: [
    { key: "Compatibility", label: "Compatibility", placeholder: "e.g. Universal / USB-C" },
    { key: "Material", label: "Material", placeholder: "e.g. Polycarbonate / Aluminum" },
    { key: "Colour", label: "Colour", placeholder: "e.g. Matte Black" },
    { key: "Connectivity", label: "Connectivity", placeholder: "e.g. Bluetooth 5.3 / USB-C" },
    { key: "Power Rating", label: "Power Rating", placeholder: "e.g. 65W PD" },
  ],
};

export const VERIFIED_REFERENCE_CATALOG: Omit<CatalogSuggestion, "source">[] = [
  {
    id: "ref-sam-s25",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "smartphones",
    brand: "Samsung",
    name: "Samsung Galaxy S25 5G",
    model: "SM-S931B",
    description:
      "Compact flagship 5G smartphone featuring Snapdragon 8 Elite for Galaxy, 6.2-inch Dynamic AMOLED 2X 120Hz display, and pro-grade triple camera with Galaxy AI.",
    warrantyInfo: "1 Year Official Samsung India Warranty",
    suggestedPrice: 80999,
    specifications: {
      RAM: "12GB",
      Storage: "256GB",
      Processor: "Snapdragon 8 Elite for Galaxy",
      Display: "6.2\" FHD+ Dynamic AMOLED 2X (120Hz)",
      Battery: "4000mAh / 25W Fast Charge",
      Camera: "50MP Wide + 12MP Ultra Wide + 10MP 3x",
      OS: "Android 15 (One UI 7)",
      Colour: "Icyblue",
    },
    features: ["Galaxy AI", "IP68 Water Resistant", "Armor Aluminum 2 Frame"],
    colors: ["Icyblue", "Silver Shadow", "Navy", "Mint"],
    variants: ["12GB / 128GB", "12GB / 256GB", "12GB / 512GB"],
    images: ["/images/hero-smartphone.jpg"],
    dimensions: "146.9 x 70.5 x 7.2 mm · 162g",
  },
  {
    id: "ref-app-16",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "smartphones",
    brand: "Apple",
    name: "Apple iPhone 16",
    model: "A3287",
    description:
      "Apple A18 chip with Camera Control button, 48MP Fusion camera with 2x optical-quality telephoto, and Action Button in aerospace-grade aluminum.",
    warrantyInfo: "1 Year Official Apple India Warranty",
    suggestedPrice: 79900,
    specifications: {
      RAM: "8GB",
      Storage: "128GB",
      Processor: "Apple A18 (3nm)",
      Display: "6.1\" Super Retina XDR OLED",
      Battery: "Up to 22 hrs video playback / MagSafe",
      Camera: "48MP Fusion + 12MP Ultra Wide",
      OS: "iOS 18",
      Colour: "Ultramarine",
    },
    features: ["Camera Control", "Ceramic Shield Front", "IP68 Rating"],
    colors: ["Ultramarine", "Teal", "Pink", "White", "Black"],
    variants: ["128GB", "256GB", "512GB"],
    images: ["/images/hero-smartphone.jpg"],
    dimensions: "147.6 x 71.6 x 7.8 mm · 170g",
  },
  {
    id: "ref-op-13r",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "smartphones",
    brand: "OnePlus",
    name: "OnePlus 13R 5G",
    model: "CPH2691",
    description:
      "Flagship performance with Snapdragon 8 Gen 3, massive 6000mAh battery, 80W SUPERVOOC charging, and 1.5K ProXDR LTPO display.",
    warrantyInfo: "1 Year OnePlus India Warranty",
    suggestedPrice: 42999,
    specifications: {
      RAM: "12GB",
      Storage: "256GB",
      Processor: "Snapdragon 8 Gen 3",
      Display: "6.78\" 1.5K ProXDR LTPO (120Hz)",
      Battery: "6000mAh / 80W SUPERVOOC",
      Camera: "50MP Main + 50MP 2x Telephoto + 8MP UW",
      OS: "Android 15 (OxygenOS 15)",
      Colour: "Nebula Noir",
    },
    features: ["6000mAh Battery", "Gorilla Glass 7i", "Dual Stereo Speakers"],
    colors: ["Nebula Noir", "Astral Trail"],
    variants: ["12GB / 256GB", "16GB / 512GB"],
    images: ["/images/hero-smartphone.jpg"],
  },
  {
    id: "ref-lg-c4",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "televisions",
    brand: "LG",
    name: "LG 55\" 4K OLED evo C4 Smart TV",
    model: "OLED55C46LA",
    description:
      "Self-lit OLED evo pixels powered by α9 AI Processor 4K Gen7 with Dolby Vision, Dolby Atmos, and 144Hz gaming support.",
    warrantyInfo: "2 Years LG India Warranty",
    suggestedPrice: 129990,
    specifications: {
      "Screen Size": "55 inch",
      Resolution: "4K Ultra HD (3840x2160)",
      "Display Technology": "OLED evo 120Hz / 144Hz VRR",
      OS: "webOS 24",
      Connectivity: "4x HDMI 2.1, 3x USB, Wi-Fi 5, Bluetooth 5.1",
    },
    features: ["Dolby Vision & Atmos", "G-Sync & FreeSync", "ThinQ AI"],
    colors: ["Dark Silver"],
    variants: ["55 inch", "65 inch"],
    images: ["/images/cat-tv.jpg"],
  },
  {
    id: "ref-sam-fridge",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "refrigerators",
    brand: "Samsung",
    name: "Samsung 330L Convertible 5-in-1 Refrigerator",
    model: "RT34DG5A4DBXHL",
    description:
      "Double-door frost-free refrigerator with Digital Inverter Technology, Twin Cooling Plus, and 5-in-1 convertible modes.",
    warrantyInfo: "1 Year Product + 20 Years Digital Inverter Compressor",
    suggestedPrice: 37990,
    specifications: {
      Capacity: "330 Liters",
      "Door Type": "Double Door",
      "Energy Rating": "3 Star",
      Compressor: "Digital Inverter",
      "Cooling Technology": "Twin Cooling Plus Frost-Free",
    },
    features: ["Convertible 5-in-1", "Stabilizer Free Operation", "Power Cool"],
    colors: ["Luxe Black", "Elegant Inox"],
    variants: ["330L / 3 Star"],
    images: ["/images/cat-fridge.jpg"],
  },
  {
    id: "ref-lum-eco",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "inverters",
    brand: "Luminous",
    name: "Luminous Eco Volt Neo 1050 Sine Wave Inverter",
    model: "ECOVOLT-NEO-1050",
    description:
      "Pure sine wave home UPS inverter designed to safely run TVs, laptops, fans, and LED lights with intelligent battery charging.",
    warrantyInfo: "36 Months Luminous India Warranty",
    suggestedPrice: 6490,
    specifications: {
      "Power Capacity": "900VA / 756W",
      Voltage: "12V DC / 230V AC",
      "Supported Load": "3 Fans, 4 LED Lights, 1 Smart TV",
      Waveform: "Pure Sine Wave",
      Warranty: "36 Months",
    },
    features: ["Low Voltage Charging", "Thermal Protection", "Silent Operation"],
    colors: ["White & Blue"],
    variants: ["900VA / 12V"],
    images: ["/images/cat-inverter.jpg"],
  },
  {
    id: "ref-exd-150",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "batteries",
    brand: "Exide",
    name: "Exide InvaMaster 150Ah Tubular Battery",
    model: "IMST1500",
    description:
      "Long-life tall tubular inverter battery engineered for frequent power cuts with fast recharge capability.",
    warrantyInfo: "48 Months Warranty (36F + 12P)",
    suggestedPrice: 12990,
    specifications: {
      "Battery Capacity": "150Ah @ C20",
      "Battery Type": "Short Tubular",
      Voltage: "12V",
      "Supported Load": "Single Battery Home UPS",
      Warranty: "48 Months",
    },
    features: ["Electrolyte Level Indicators", "Low Maintenance"],
    colors: ["White / Red"],
    variants: ["150Ah"],
    images: ["/images/cat-inverter.jpg"],
  },
  {
    id: "ref-anker-100w",
    sourceLabel: "Verified Manufacturer Spec Sheet",
    categorySlug: "chargers-and-cables",
    brand: "Anker",
    name: "Anker Prime 100W GaN Wall Charger",
    model: "A2343",
    description:
      "Ultra-compact 3-port GaN wall charger capable of fast charging MacBook Pro, iPhone 16 Pro, and Galaxy S25 simultaneously.",
    warrantyInfo: "18 Months Replacement Warranty",
    suggestedPrice: 4999,
    specifications: {
      Compatibility: "USB-C PD 3.0 Laptops & Phones",
      Material: "Flame-Retardant Matte Polycarbonate",
      Colour: "Space Gray",
      Connectivity: "2x USB-C, 1x USB-A",
      "Power Rating": "100W Max",
    },
    features: ["ActiveShield 2.0", "Foldable Plug", "Simultaneous 3-Device Charge"],
    colors: ["Space Gray"],
    variants: ["100W / 3-Port"],
    images: ["/images/cat-accessories.jpg"],
  },
];

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[n];
}

export function fuzzyMatchScore(text: string, query: string): number {
  const t = text.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  if (t.includes(q)) return 100 - t.indexOf(q);

  const qTokens = q.split(/\s+/).filter(Boolean);
  const tTokens = t.split(/[\s\-_/]+/).filter(Boolean);

  let score = 0;
  for (const qt of qTokens) {
    if (t.includes(qt)) {
      score += 25;
      continue;
    }
    let bestDist = Infinity;
    for (const tt of tTokens) {
      const d = levenshtein(qt, tt.slice(0, Math.max(qt.length + 1, 3)));
      if (d < bestDist) bestDist = d;
    }
    if (bestDist <= 1) score += 18;
    else if (bestDist <= 2 && qt.length >= 4) score += 10;
  }
  return score;
}
