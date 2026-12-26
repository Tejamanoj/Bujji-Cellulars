export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  categorySlug: string;
  price: number;
  originalPrice?: number;
  image: string;
  badge?: string;
  inStock: boolean;
  isDemo?: boolean;
  quickAddLimit?: number;
  rating: number;
  specs: string[];
  colors?: string[];
}

export interface CategoryItem {
  name: string;
  slug: string;
  description: string;
  itemCount: string;
  iconName:
  | "Smartphone"
  | "Headphones"
  | "Cable"
  | "Earbuds"
  | "Chargers"
  | "Shield"
  | "Sparkles"
  | "Zap"
  | "Battery"
  | "Refrigerator"
  | "Tv"
  | "Laptops";
}

export interface OfferItem {
  id: string;
  title: string;
  subtitle: string;
  code: string;
  discountLabel: string;
  validUntil: string;
  href: string;
}

export interface TestimonialItem {
  id: string;
  name: string;
  location: string;
  serviceOrProduct: string;
  rating: number;
  quote: string;
}
