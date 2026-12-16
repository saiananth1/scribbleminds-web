export interface CustomerOrder {
  orderId: number;
  customerName: string;
  isPaid: boolean;
  totalAmount: number;
  currency: string;
  items: ItemsItem[];
  address: Address;
  discountCode: null;
}

export interface Address {
  city: string;
  postalCode: string;
  country: string;
}

export interface ItemsItem {
  sku: string;
  quantity: number;
  price: number;
}