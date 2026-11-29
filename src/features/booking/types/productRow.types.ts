export type ProductCategoryEmbed = {
  category_code: string;
  category_name: string;
};

export type ProductRow = {
  product_id: string;
  seller_id: string;
  product_name: string;
  description: string | null;
  price: number;
  duration_minutes: number;
  product_status: string;
  product_categories: ProductCategoryEmbed | ProductCategoryEmbed[] | null;
};