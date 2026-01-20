// User represents an authenticated user
export interface User {
  id: string;
  email: string;
  name: string;
  companyIds: string[]; // Companies the user owns/has access to
  [key: string]: unknown;
}

// Company represents a business entity
export interface Company {
  id: string;
  name: string;
  slug: string;
  industry: string;
  createdAt: string;
  [key: string]: unknown;
}

// Order status enum
export type OrderStatus = 
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

// Order item within an order
export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  [key: string]: unknown;
}

// Customer who placed the order
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  [key: string]: unknown;
}

// Shipping address
export interface ShippingAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  [key: string]: unknown;
}

// Main Order type
export interface Order {
  id: string;
  orderNumber: string;
  companyId: string;
  customer: Customer;
  items: OrderItem[];
  status: OrderStatus;
  subtotal: number;
  tax: number;
  shippingCost: number;
  totalAmount: number;
  currency: string;
  shippingAddress: ShippingAddress;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

// Tool response types with index signatures for MCP SDK compatibility

export interface ListCompaniesResponse {
  companies: Company[];
  count: number;
  [key: string]: unknown;
}

export interface ListOrdersResponse {
  orders: OrderSummary[];
  count: number;
  companyId: string;
  companyName: string;
  [key: string]: unknown;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  status: OrderStatus;
  totalAmount: number;
  currency: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface GetOrderResponse {
  order: Order;
  companyId: string;
  companyName: string;
  [key: string]: unknown;
}

export interface UpdateOrderStatusResponse {
  success: boolean;
  order: Order;
  companyId: string;
  companyName: string;
  message: string;
  [key: string]: unknown;
}
