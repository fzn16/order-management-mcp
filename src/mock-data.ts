import type { User, Company, Order, OrderStatus } from './types.js';

// Mock Users Database
export const mockUsers: Map<string, User> = new Map([
  ['user_001', {
    id: 'user_001',
    email: 'john@example.com',
    name: 'John Smith',
    companyIds: ['company_001', 'company_002']
  }],
  ['user_002', {
    id: 'user_002',
    email: 'jane@example.com',
    name: 'Jane Doe',
    companyIds: ['company_003']
  }],
  ['user_003', {
    id: 'user_003',
    email: 'bob@example.com',
    name: 'Bob Wilson',
    companyIds: ['company_001', 'company_003']
  }]
]);

// Mock Companies Database
export const mockCompanies: Map<string, Company> = new Map([
  ['company_001', {
    id: 'company_001',
    name: 'Tech Gadgets Inc',
    slug: 'tech-gadgets',
    industry: 'Electronics',
    createdAt: '2023-01-15T10:00:00Z'
  }],
  ['company_002', {
    id: 'company_002',
    name: 'Fashion Forward',
    slug: 'fashion-forward',
    industry: 'Apparel',
    createdAt: '2023-03-20T14:30:00Z'
  }],
  ['company_003', {
    id: 'company_003',
    name: 'Home Essentials Co',
    slug: 'home-essentials',
    industry: 'Home & Garden',
    createdAt: '2022-11-05T09:15:00Z'
  }]
]);

// Mock Orders Database
export const mockOrders: Map<string, Order> = new Map([
  // Orders for Tech Gadgets Inc (company_001)
  ['order_001', {
    id: 'order_001',
    orderNumber: 'TG-2024-0001',
    companyId: 'company_001',
    customer: {
      id: 'cust_001',
      name: 'Alice Johnson',
      email: 'alice@customer.com',
      phone: '+1-555-0101'
    },
    items: [
      {
        id: 'item_001',
        productId: 'prod_001',
        productName: 'Wireless Bluetooth Headphones',
        quantity: 2,
        unitPrice: 79.99,
        totalPrice: 159.98
      },
      {
        id: 'item_002',
        productId: 'prod_002',
        productName: 'USB-C Charging Cable',
        quantity: 3,
        unitPrice: 14.99,
        totalPrice: 44.97
      }
    ],
    status: 'processing',
    subtotal: 204.95,
    tax: 16.40,
    shippingCost: 9.99,
    totalAmount: 231.34,
    currency: 'USD',
    shippingAddress: {
      street: '123 Main St',
      city: 'San Francisco',
      state: 'CA',
      postalCode: '94102',
      country: 'USA'
    },
    notes: 'Please leave at front door',
    createdAt: '2024-01-10T08:30:00Z',
    updatedAt: '2024-01-10T14:00:00Z'
  }],
  ['order_002', {
    id: 'order_002',
    orderNumber: 'TG-2024-0002',
    companyId: 'company_001',
    customer: {
      id: 'cust_002',
      name: 'Michael Brown',
      email: 'michael@customer.com'
    },
    items: [
      {
        id: 'item_003',
        productId: 'prod_003',
        productName: 'Smart Watch Pro',
        quantity: 1,
        unitPrice: 299.99,
        totalPrice: 299.99
      }
    ],
    status: 'shipped',
    subtotal: 299.99,
    tax: 24.00,
    shippingCost: 0,
    totalAmount: 323.99,
    currency: 'USD',
    shippingAddress: {
      street: '456 Oak Ave',
      city: 'Los Angeles',
      state: 'CA',
      postalCode: '90001',
      country: 'USA'
    },
    createdAt: '2024-01-08T16:45:00Z',
    updatedAt: '2024-01-11T10:00:00Z'
  }],
  ['order_003', {
    id: 'order_003',
    orderNumber: 'TG-2024-0003',
    companyId: 'company_001',
    customer: {
      id: 'cust_003',
      name: 'Sarah Williams',
      email: 'sarah@customer.com',
      phone: '+1-555-0103'
    },
    items: [
      {
        id: 'item_004',
        productId: 'prod_004',
        productName: 'Portable Power Bank 20000mAh',
        quantity: 2,
        unitPrice: 49.99,
        totalPrice: 99.98
      },
      {
        id: 'item_005',
        productId: 'prod_005',
        productName: 'Wireless Mouse',
        quantity: 1,
        unitPrice: 34.99,
        totalPrice: 34.99
      }
    ],
    status: 'pending',
    subtotal: 134.97,
    tax: 10.80,
    shippingCost: 5.99,
    totalAmount: 151.76,
    currency: 'USD',
    shippingAddress: {
      street: '789 Pine Rd',
      city: 'Seattle',
      state: 'WA',
      postalCode: '98101',
      country: 'USA'
    },
    createdAt: '2024-01-12T09:00:00Z',
    updatedAt: '2024-01-12T09:00:00Z'
  }],

  // Orders for Fashion Forward (company_002)
  ['order_004', {
    id: 'order_004',
    orderNumber: 'FF-2024-0001',
    companyId: 'company_002',
    customer: {
      id: 'cust_004',
      name: 'Emily Davis',
      email: 'emily@customer.com',
      phone: '+1-555-0104'
    },
    items: [
      {
        id: 'item_006',
        productId: 'prod_006',
        productName: 'Cashmere Sweater - Navy Blue',
        quantity: 1,
        unitPrice: 189.00,
        totalPrice: 189.00
      },
      {
        id: 'item_007',
        productId: 'prod_007',
        productName: 'Leather Belt - Brown',
        quantity: 1,
        unitPrice: 65.00,
        totalPrice: 65.00
      }
    ],
    status: 'delivered',
    subtotal: 254.00,
    tax: 20.32,
    shippingCost: 12.99,
    totalAmount: 287.31,
    currency: 'USD',
    shippingAddress: {
      street: '321 Fashion Blvd',
      city: 'New York',
      state: 'NY',
      postalCode: '10001',
      country: 'USA'
    },
    createdAt: '2024-01-05T11:20:00Z',
    updatedAt: '2024-01-09T15:30:00Z'
  }],
  ['order_005', {
    id: 'order_005',
    orderNumber: 'FF-2024-0002',
    companyId: 'company_002',
    customer: {
      id: 'cust_005',
      name: 'David Lee',
      email: 'david@customer.com'
    },
    items: [
      {
        id: 'item_008',
        productId: 'prod_008',
        productName: 'Slim Fit Jeans - Dark Wash',
        quantity: 2,
        unitPrice: 89.99,
        totalPrice: 179.98
      }
    ],
    status: 'confirmed',
    subtotal: 179.98,
    tax: 14.40,
    shippingCost: 7.99,
    totalAmount: 202.37,
    currency: 'USD',
    shippingAddress: {
      street: '555 Style St',
      city: 'Chicago',
      state: 'IL',
      postalCode: '60601',
      country: 'USA'
    },
    createdAt: '2024-01-11T14:00:00Z',
    updatedAt: '2024-01-11T16:30:00Z'
  }],

  // Orders for Home Essentials Co (company_003)
  ['order_006', {
    id: 'order_006',
    orderNumber: 'HE-2024-0001',
    companyId: 'company_003',
    customer: {
      id: 'cust_006',
      name: 'Jennifer Martinez',
      email: 'jennifer@customer.com',
      phone: '+1-555-0106'
    },
    items: [
      {
        id: 'item_009',
        productId: 'prod_009',
        productName: 'Ceramic Plant Pot Set (3 pcs)',
        quantity: 1,
        unitPrice: 45.99,
        totalPrice: 45.99
      },
      {
        id: 'item_010',
        productId: 'prod_010',
        productName: 'Indoor Herb Garden Kit',
        quantity: 1,
        unitPrice: 32.99,
        totalPrice: 32.99
      },
      {
        id: 'item_011',
        productId: 'prod_011',
        productName: 'Watering Can - Copper Finish',
        quantity: 1,
        unitPrice: 28.99,
        totalPrice: 28.99
      }
    ],
    status: 'processing',
    subtotal: 107.97,
    tax: 8.64,
    shippingCost: 11.99,
    totalAmount: 128.60,
    currency: 'USD',
    shippingAddress: {
      street: '888 Garden Way',
      city: 'Portland',
      state: 'OR',
      postalCode: '97201',
      country: 'USA'
    },
    notes: 'Gift wrap requested',
    createdAt: '2024-01-09T10:15:00Z',
    updatedAt: '2024-01-10T08:00:00Z'
  }],
  ['order_007', {
    id: 'order_007',
    orderNumber: 'HE-2024-0002',
    companyId: 'company_003',
    customer: {
      id: 'cust_007',
      name: 'Robert Taylor',
      email: 'robert@customer.com'
    },
    items: [
      {
        id: 'item_012',
        productId: 'prod_012',
        productName: 'Scented Candle Collection',
        quantity: 3,
        unitPrice: 24.99,
        totalPrice: 74.97
      }
    ],
    status: 'cancelled',
    subtotal: 74.97,
    tax: 6.00,
    shippingCost: 5.99,
    totalAmount: 86.96,
    currency: 'USD',
    shippingAddress: {
      street: '999 Comfort Lane',
      city: 'Denver',
      state: 'CO',
      postalCode: '80201',
      country: 'USA'
    },
    notes: 'Cancelled by customer',
    createdAt: '2024-01-07T17:30:00Z',
    updatedAt: '2024-01-08T09:00:00Z'
  }],
  ['order_008', {
    id: 'order_008',
    orderNumber: 'HE-2024-0003',
    companyId: 'company_003',
    customer: {
      id: 'cust_008',
      name: 'Lisa Anderson',
      email: 'lisa@customer.com',
      phone: '+1-555-0108'
    },
    items: [
      {
        id: 'item_013',
        productId: 'prod_013',
        productName: 'Premium Bedding Set - Queen',
        quantity: 1,
        unitPrice: 159.99,
        totalPrice: 159.99
      },
      {
        id: 'item_014',
        productId: 'prod_014',
        productName: 'Memory Foam Pillow (2 pack)',
        quantity: 1,
        unitPrice: 79.99,
        totalPrice: 79.99
      }
    ],
    status: 'pending',
    subtotal: 239.98,
    tax: 19.20,
    shippingCost: 0,
    totalAmount: 259.18,
    currency: 'USD',
    shippingAddress: {
      street: '777 Sleep St',
      city: 'Austin',
      state: 'TX',
      postalCode: '78701',
      country: 'USA'
    },
    createdAt: '2024-01-12T20:00:00Z',
    updatedAt: '2024-01-12T20:00:00Z'
  }]
]);

// Helper function to get orders by company
export function getOrdersByCompany(companyId: string): Order[] {
  return Array.from(mockOrders.values()).filter(
    order => order.companyId === companyId
  );
}

// Helper function to get companies for a user
export function getCompaniesForUser(userId: string): Company[] {
  const user = mockUsers.get(userId);
  if (!user) return [];
  
  return user.companyIds
    .map(id => mockCompanies.get(id))
    .filter((company): company is Company => company !== undefined);
}

// Helper function to check if user owns company
export function userOwnsCompany(userId: string, companyId: string): boolean {
  const user = mockUsers.get(userId);
  if (!user) return false;
  return user.companyIds.includes(companyId);
}

// Valid status transitions
export const validStatusTransitions: Record<OrderStatus, OrderStatus[]> = {
  'pending': ['confirmed', 'cancelled'],
  'confirmed': ['processing', 'cancelled'],
  'processing': ['shipped', 'cancelled'],
  'shipped': ['delivered'],
  'delivered': ['refunded'],
  'cancelled': [],
  'refunded': []
};

export function canTransitionStatus(currentStatus: OrderStatus, newStatus: OrderStatus): boolean {
  return validStatusTransitions[currentStatus].includes(newStatus);
}
