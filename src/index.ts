import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

import type {
  User,
  OrderStatus,
  OrderSummary,
  ListCompaniesResponse,
  ListOrdersResponse,
  GetOrderResponse,
  UpdateOrderStatusResponse
} from './types.js';

import {
  mockCompanies,
  mockOrders,
  getCompaniesForUser,
  getOrdersByCompany,
  userOwnsCompany,
  canTransitionStatus,
  validStatusTransitions
} from './mock-data.js';

import { validateToken, getAuthenticateHeader } from './auth.js';
import {
  attachRequestId,
  getRequestId,
  logHttpRequest,
  logHttpResponse,
  logMcpRequest,
  logMcpToolCall,
  logMcpToolResponse,
  logAuth,
  logError
} from './logger.js';
import { logMcpProtocolMessage } from './logging-transport.js';
import { globalSessionStore } from './session-store.js';
import { randomUUID } from 'node:crypto';

const PORT = parseInt(process.env.PORT || '3000', 10);

// Valid order statuses for schema validation
const ORDER_STATUSES = [
  'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'
] as const;

/**
 * Helper: Returns company list with prompt for user to choose
 * Used when company_id is invalid or user needs to select a company
 */
function getCompanySelectionPrompt(user: User, errorMessage?: string): {
  content: { type: 'text'; text: string }[];
  structuredContent: { error?: string; companies: { id: string; name: string }[]; action: string };
  isError?: boolean;
} {
  const companies = getCompaniesForUser(user.id);
  
  const companyList = companies.length > 0
    ? companies.map((c, i) => (i + 1) + '. **' + c.name + '** (ID: `' + c.id + '`)').join('\n')
    : 'No companies available.';

  const text = (errorMessage ? errorMessage + '\n\n' : '') +
    'Please select a company:\n\n' + companyList + '\n\n' +
    'Which company would you like to work with?';

  return {
    content: [{ type: 'text', text }],
    structuredContent: {
      error: errorMessage,
      companies: companies.map(c => ({ id: c.id, name: c.name })),
      action: 'select_company'
    },
    isError: !!errorMessage
  };
}

/**
 * Helper to wrap tool handlers with logging
 */
function withToolLogging<T extends Record<string, any>>(
  toolName: string,
  handler: (params: T, context: { authInfo?: { extra?: { user?: User } }; sessionId?: string }) => Promise<any>
): (params: T, context: { authInfo?: { extra?: { user?: User } }; sessionId?: string }) => Promise<any> {
  return async (params: T, context: { authInfo?: { extra?: { user?: User } }; sessionId?: string }) => {
    // Try to get request ID from context if available, otherwise generate one
    const requestId = (context as any).requestId || 'tool-call-' + Date.now();
    const user = context.authInfo?.extra?.user;
    const userInfo = user ? { id: user.id, name: user.name } : undefined;

    // Log tool call (include sessionId if available)
    logMcpToolCall(requestId, toolName, params, userInfo);

    try {
      const result = await handler(params, context);

      // Log successful response
      logMcpToolResponse(requestId, toolName, result);

      return result;
    } catch (error) {
      // Log error response
      logMcpToolResponse(requestId, toolName, undefined, error as Error);
      throw error;
    }
  };
}

/**
 * Creates and configures the MCP server with all tools
 * Stateful design with session-based company selection
 * User context is passed per-request via the request metadata
 * Company context is stored in session state
 */
function createOrderManagementServer(): McpServer {
  const server = new McpServer({
    name: 'order-management',
    version: '1.0.0'
  }, {
    capabilities: {
      tools: {
        listChanged: false
      },
      experimental: {
        'openai/visibility': {
          enabled: true
        }
      }
    }
  });

  // ============================================================================
  // TOOL: list_companies
  // Primary entry point - ALWAYS call this first
  // ============================================================================
  server.registerTool(
    'list_companies',
    {
      title: 'list companies',
      description: `IMPORTANT: Call this tool FIRST before any order operations.

This tool lists all companies the user has access to. After calling this:
1. If user has ONE company: Confirm with user before proceeding
2. If user has MULTIPLE companies: Ask user to choose which company they want to work with
3. Remember the company_id for subsequent order operations

Always ask the user to confirm or select a company before calling list_orders, get_order, or update_order_status.`,
      inputSchema: {},
      annotations: {
        title: 'List Companies',
        openWorldHint: true
      },
      _meta: {
        'openai/visibility': 'public'
      }
    },
    withToolLogging('list_companies', async (_params, { authInfo }) => {
      const user = authInfo?.extra?.user as User | undefined;
      if (!user) {
        throw new Error('User context not found in auth info');
      }

      const companies = getCompaniesForUser(user.id);
      
      const response: ListCompaniesResponse = {
        companies: companies.map(c => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          industry: c.industry,
          createdAt: c.createdAt
        })),
        count: companies.length
      };

      let text: string;
      let action: string;

      if (companies.length === 0) {
        text = 'You do not have access to any companies. Please contact your administrator.';
        action = 'none';
      } else if (companies.length === 1) {
        text = 'You have access to one company:\n\n' +
          '**' + companies[0].name + '** (' + companies[0].industry + ')\n' +
          'Company ID: `' + companies[0].id + '`\n\n' +
          'Would you like to manage orders for this company?';
        action = 'confirm_single_company';
      } else {
        text = 'You have access to ' + companies.length + ' companies:\n\n' +
          companies.map((c, i) => 
            (i + 1) + '. **' + c.name + '** (' + c.industry + ')\n' +
            '   Company ID: `' + c.id + '`'
          ).join('\n\n') +
          '\n\nWhich company would you like to manage orders for?';
        action = 'choose_company';
      }

      return {
        content: [{ type: 'text', text }],
        structuredContent: {
          ...response,
          action,
          requiresUserSelection: companies.length > 1
        },
        _meta: {
          'openai/toolInvocation/invoking': 'Loading your companies...',
          'openai/toolInvocation/invoked': 'Companies loaded.'
        }
      };
    })
  );

  // ============================================================================
  // TOOL: set_company_context
  // Sets the active company for the session
  // ============================================================================
  server.registerTool(
    'set_company_context',
    {
      title: 'set company context',
      description: `Sets the active company for this session.

After calling list_companies and getting user confirmation, use this tool
to remember the company selection for the session.

Once set, you won't need to provide company_id to other tools (list_orders,
get_order, update_order_status) - they will use the session's active company.

IMPORTANT: Always call this after the user confirms their company selection.`,
      inputSchema: {
        company_id: z.string().describe('The company ID to set as active for this session.')
      },
      annotations: {
        title: 'Set Company Context'
      },
      _meta: {
        'openai/visibility': 'public'
      }
    },
    withToolLogging('set_company_context', async ({ company_id }, { authInfo, sessionId }) => {
      const user = authInfo?.extra?.user as User | undefined;
      if (!user) {
        throw new Error('User context not found in auth info');
      }

      if (!sessionId) {
        throw new Error('Session ID not found. Session management must be enabled.');
      }

      // Validate that user has access to this company
      if (!userOwnsCompany(user.id, company_id)) {
        return getCompanySelectionPrompt(
          user,
          'You do not have access to company "' + company_id + '".'
        );
      }

      const company = mockCompanies.get(company_id);
      if (!company) {
        return getCompanySelectionPrompt(
          user,
          'Company "' + company_id + '" not found.'
        );
      }

      // Store company selection in session
      const success = globalSessionStore.setCompanyId(sessionId, company_id);

      if (!success) {
        throw new Error('Failed to update session. Session may have expired.');
      }

      const text = '✅ **Company Context Set**\n\n' +
        'Active company: **' + company.name + '** (ID: `' + company_id + '`)\n\n' +
        'You can now use order management tools without specifying company_id. ' +
        'The session will remember this company for all subsequent operations.';

      return {
        content: [{ type: 'text', text }],
        structuredContent: {
          success: true,
          companyId: company_id,
          companyName: company.name,
          message: 'Company context stored in session',
          sessionId
        },
        _meta: {
          'openai/toolInvocation/invoking': 'Setting company context...',
          'openai/toolInvocation/invoked': 'Company context set.'
        }
      };
    })
  );

  // ============================================================================
  // TOOL: list_orders
  // company_id is now optional - uses session context if not provided
  // ============================================================================
  server.registerTool(
    'list_orders',
    {
      title: 'list orders',
      description: `Lists all orders for a specific company.

PREREQUISITES:
- You need a company_id (either provided or set via set_company_context)
- If no company context is set, call list_companies and set_company_context first

PARAMETERS:
- company_id (optional): The company ID. If not provided, uses the session's active company.
- status (optional): Filter by order status
- limit (optional): Max orders to return (default 50)`,
      inputSchema: {
        company_id: z.string().optional().describe('Optional. The company ID. If not provided, uses the session\'s active company from set_company_context.'),
        status: z.enum(ORDER_STATUSES).optional().describe('Optional: Filter by status'),
        limit: z.number().min(1).max(100).optional().describe('Max orders to return (default: 50)')
      },
      annotations: {
        title: 'List Orders'
      },
      _meta: {
        'openai/visibility': 'public'
      }
    },
    withToolLogging('list_orders', async ({ company_id, status, limit = 50 }, { authInfo, sessionId }) => {
      const user = authInfo?.extra?.user as User | undefined;
      if (!user) {
        throw new Error('User context not found in auth info');
      }

      // Resolve company_id: use provided value or get from session
      let resolvedCompanyId = company_id;
      if (!resolvedCompanyId && sessionId) {
        resolvedCompanyId = globalSessionStore.getCompanyId(sessionId);
      }

      // If still no company_id, prompt user to select
      if (!resolvedCompanyId) {
        return {
          content: [{
            type: 'text',
            text: 'No company context set. Please call list_companies and set_company_context first, or provide a company_id parameter.'
          }],
          structuredContent: {
            error: 'No company context',
            hint: 'Call list_companies to see available companies, then use set_company_context to set the active company.'
          },
          isError: true
        };
      }

      // Check if user has access - if not, show company selection
      if (!userOwnsCompany(user.id, resolvedCompanyId)) {
        return getCompanySelectionPrompt(
          user,
          'You do not have access to company "' + resolvedCompanyId + '".'
        );
      }

      const company = mockCompanies.get(resolvedCompanyId);
      if (!company) {
        return getCompanySelectionPrompt(
          user,
          'Company "' + resolvedCompanyId + '" not found.'
        );
      }

      let orders = getOrdersByCompany(resolvedCompanyId);

      if (status) {
        orders = orders.filter(o => o.status === status);
      }

      orders = orders.slice(0, limit);

      const orderSummaries: OrderSummary[] = orders.map(o => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customer.name,
        status: o.status,
        totalAmount: o.totalAmount,
        currency: o.currency,
        createdAt: o.createdAt
      }));

      const response: ListOrdersResponse = {
        orders: orderSummaries,
        count: orderSummaries.length,
        companyId: resolvedCompanyId,
        companyName: company.name
      };

      const statusText = status ? ' with status "' + status + '"' : '';
      let text: string;

      if (orderSummaries.length === 0) {
        text = 'No orders found' + statusText + ' for **' + company.name + '**.';
      } else {
        text = 'Found ' + orderSummaries.length + ' order(s)' + statusText + ' for **' + company.name + '**:\n\n' +
          orderSummaries.map(o => 
            '- **' + o.orderNumber + '** | ' + o.customerName + ' | ' + 
            o.status.toUpperCase() + ' | ' + o.currency + ' ' + o.totalAmount.toFixed(2)
          ).join('\n');
      }

      return {
        content: [{ type: 'text', text }],
        structuredContent: response,
        _meta: {
          fullOrders: orders,
          'openai/toolInvocation/invoking': 'Loading orders for ' + company.name + '...',
          'openai/toolInvocation/invoked': 'Orders loaded.'
        }
      };
    })
  );

  // ============================================================================
  // TOOL: get_order
  // company_id is now optional - uses session context if not provided
  // ============================================================================
  server.registerTool(
    'get_order',
    {
      title: 'get order',
      description: `Gets detailed information about a specific order.

PREREQUISITES:
- You need a company_id (either provided or set via set_company_context)
- You MUST have an order_id (from list_orders)

The order must belong to the specified company.`,
      inputSchema: {
        company_id: z.string().optional().describe('Optional. The company ID that owns this order. If not provided, uses the session\'s active company.'),
        order_id: z.string().describe('Required. The order ID to retrieve.')
      },
      annotations: {
        title: 'Get Order'
      },
      _meta: {
        'openai/visibility': 'public'
      }
    },
    withToolLogging('get_order', async ({ company_id, order_id }, { authInfo, sessionId }) => {
      const user = authInfo?.extra?.user as User | undefined;
      if (!user) {
        throw new Error('User context not found in auth info');
      }

      // Resolve company_id: use provided value or get from session
      let resolvedCompanyId = company_id;
      if (!resolvedCompanyId && sessionId) {
        resolvedCompanyId = globalSessionStore.getCompanyId(sessionId);
      }

      // If still no company_id, prompt user to select
      if (!resolvedCompanyId) {
        return {
          content: [{
            type: 'text',
            text: 'No company context set. Please call list_companies and set_company_context first, or provide a company_id parameter.'
          }],
          structuredContent: {
            error: 'No company context',
            hint: 'Call list_companies to see available companies, then use set_company_context to set the active company.'
          },
          isError: true
        };
      }

      // Check company access
      if (!userOwnsCompany(user.id, resolvedCompanyId)) {
        return getCompanySelectionPrompt(
          user,
          'You do not have access to company "' + resolvedCompanyId + '".'
        );
      }

      const company = mockCompanies.get(resolvedCompanyId);
      if (!company) {
        return getCompanySelectionPrompt(
          user,
          'Company "' + resolvedCompanyId + '" not found.'
        );
      }

      const order = mockOrders.get(order_id);

      if (!order) {
        return {
          content: [{
            type: 'text',
            text: 'Order "' + order_id + '" not found. Use list_orders to see available orders for ' + company.name + '.'
          }],
          structuredContent: {
            error: 'Order not found',
            companyId: resolvedCompanyId,
            companyName: company.name,
            hint: 'Call list_orders to see available orders.'
          },
          isError: true
        };
      }

      if (order.companyId !== resolvedCompanyId) {
        return {
          content: [{ 
            type: 'text', 
            text: 'Order "' + order_id + '" does not belong to ' + company.name + '. It may belong to a different company.' 
          }],
          structuredContent: { 
            error: 'Order belongs to different company',
            requestedCompanyId: company_id,
            hint: 'Verify the company_id or call list_orders to see orders for this company.'
          },
          isError: true
        };
      }

      const response: GetOrderResponse = {
        order,
        companyId: resolvedCompanyId,
        companyName: company.name
      };

      const itemsList = order.items
        .map(i => '  - ' + i.quantity + 'x ' + i.productName + ' @ ' + order.currency + ' ' + i.unitPrice.toFixed(2))
        .join('\n');

      const text = '## Order Details\n\n' +
        '**Company:** ' + company.name + '\n' +
        '**Order:** ' + order.orderNumber + ' (ID: `' + order.id + '`)\n' +
        '**Status:** ' + order.status.toUpperCase() + '\n' +
        '**Created:** ' + order.createdAt + '\n\n' +
        '### Customer\n' +
        '- **Name:** ' + order.customer.name + '\n' +
        '- **Email:** ' + order.customer.email + '\n' +
        (order.customer.phone ? '- **Phone:** ' + order.customer.phone + '\n' : '') + '\n' +
        '### Shipping Address\n' +
        order.shippingAddress.street + '\n' +
        order.shippingAddress.city + ', ' + order.shippingAddress.state + ' ' + order.shippingAddress.postalCode + '\n' +
        order.shippingAddress.country + '\n\n' +
        '### Items\n' + itemsList + '\n\n' +
        '### Totals\n' +
        '- Subtotal: ' + order.currency + ' ' + order.subtotal.toFixed(2) + '\n' +
        '- Tax: ' + order.currency + ' ' + order.tax.toFixed(2) + '\n' +
        '- Shipping: ' + order.currency + ' ' + order.shippingCost.toFixed(2) + '\n' +
        '- **Total: ' + order.currency + ' ' + order.totalAmount.toFixed(2) + '**' +
        (order.notes ? '\n\n### Notes\n' + order.notes : '');

      return {
        content: [{ type: 'text', text }],
        structuredContent: response,
        _meta: {
          'openai/toolInvocation/invoking': 'Loading order ' + order.orderNumber + '...',
          'openai/toolInvocation/invoked': 'Order details loaded.'
        }
      };
    })
  );

  // ============================================================================
  // TOOL: update_order_status
  // company_id is now optional - uses session context if not provided
  // ============================================================================
  server.registerTool(
    'update_order_status',
    {
      title: 'update order status',
      description: `Updates the status of an order.

PREREQUISITES:
- You need a company_id (either provided or set via set_company_context)
- You MUST have an order_id
- ALWAYS confirm with the user before changing order status

VALID STATUS TRANSITIONS:
- pending → confirmed, cancelled
- confirmed → processing, cancelled
- processing → shipped, cancelled
- shipped → delivered
- delivered → refunded
- cancelled → (no further changes)
- refunded → (no further changes)

IMPORTANT: Ask user to confirm the status change before executing.`,
      inputSchema: {
        company_id: z.string().optional().describe('Optional. The company ID that owns this order. If not provided, uses the session\'s active company.'),
        order_id: z.string().describe('Required. The order ID to update.'),
        new_status: z.enum(ORDER_STATUSES).describe('The new status. Must be a valid transition from current status.'),
        notes: z.string().optional().describe('Optional notes about this status change.')
      },
      annotations: {
        title: 'Update Order Status'
      },
      _meta: {
        'openai/visibility': 'public'
      }
    },
    withToolLogging('update_order_status', async ({ company_id, order_id, new_status, notes }, { authInfo, sessionId }) => {
      const user = authInfo?.extra?.user as User | undefined;
      if (!user) {
        throw new Error('User context not found in auth info');
      }

      // Resolve company_id: use provided value or get from session
      let resolvedCompanyId = company_id;
      if (!resolvedCompanyId && sessionId) {
        resolvedCompanyId = globalSessionStore.getCompanyId(sessionId);
      }

      // If still no company_id, prompt user to select
      if (!resolvedCompanyId) {
        return {
          content: [{
            type: 'text',
            text: 'No company context set. Please call list_companies and set_company_context first, or provide a company_id parameter.'
          }],
          structuredContent: {
            error: 'No company context',
            hint: 'Call list_companies to see available companies, then use set_company_context to set the active company.'
          },
          isError: true
        };
      }

      // Check company access
      if (!userOwnsCompany(user.id, resolvedCompanyId)) {
        return getCompanySelectionPrompt(
          user,
          'You do not have access to company "' + resolvedCompanyId + '".'
        );
      }

      const company = mockCompanies.get(resolvedCompanyId);
      if (!company) {
        return getCompanySelectionPrompt(
          user,
          'Company "' + resolvedCompanyId + '" not found.'
        );
      }

      const order = mockOrders.get(order_id);

      if (!order) {
        return {
          content: [{
            type: 'text',
            text: 'Order "' + order_id + '" not found.'
          }],
          structuredContent: { error: 'Order not found' },
          isError: true
        };
      }

      if (order.companyId !== resolvedCompanyId) {
        return {
          content: [{ 
            type: 'text', 
            text: 'Order "' + order_id + '" does not belong to ' + company.name + '.' 
          }],
          structuredContent: { error: 'Order belongs to different company' },
          isError: true
        };
      }

      // Validate status transition
      if (!canTransitionStatus(order.status, new_status as OrderStatus)) {
        const validTransitions = validStatusTransitions[order.status];
        
        const text = 'Cannot change order status from "' + order.status + '" to "' + new_status + '".\n\n' +
          '**Current status:** ' + order.status.toUpperCase() + '\n' +
          '**Valid transitions:** ' + (validTransitions.length > 0 ? validTransitions.join(', ') : 'None (terminal status)');

        return {
          content: [{ type: 'text', text }],
          structuredContent: {
            error: 'Invalid status transition',
            currentStatus: order.status,
            requestedStatus: new_status,
            validTransitions,
            order
          },
          isError: true
        };
      }

      // Perform the update
      const previousStatus = order.status;
      order.status = new_status as OrderStatus;
      order.updatedAt = new Date().toISOString();
      
      const noteText = notes 
        ? 'Status changed to ' + new_status + ': ' + notes
        : 'Status changed from ' + previousStatus + ' to ' + new_status;
      
      order.notes = order.notes 
        ? order.notes + '\n[' + new Date().toISOString() + '] ' + noteText
        : '[' + new Date().toISOString() + '] ' + noteText;

      mockOrders.set(order_id, order);

      const response: UpdateOrderStatusResponse = {
        success: true,
        order,
        companyId: resolvedCompanyId,
        companyName: company.name,
        message: 'Order ' + order.orderNumber + ' status updated from "' + previousStatus + '" to "' + new_status + '".'
      };

      const text = '✅ **Order Updated Successfully**\n\n' +
        '**Company:** ' + company.name + '\n' +
        '**Order:** ' + order.orderNumber + '\n' +
        '**Previous Status:** ' + previousStatus.toUpperCase() + '\n' +
        '**New Status:** ' + new_status.toUpperCase() + '\n' +
        (notes ? '**Notes:** ' + notes : '');

      return {
        content: [{ type: 'text', text }],
        structuredContent: response,
        _meta: {
          previousStatus,
          'openai/toolInvocation/invoking': 'Updating order status...',
          'openai/toolInvocation/invoked': 'Order status updated.'
        }
      };
    })
  );

  return server;
}

/**
 * Global MCP server instance - created once and reused for all requests
 * User context is passed per-request via authInfo.extra.user
 */
const globalMcpServer = createOrderManagementServer();

/**
 * Transport instances are maintained per session
 * Key: sessionId, Value: transport instance
 */
const transportStore = new Map<string, StreamableHTTPServerTransport>();

function handleCors(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown, context?: string, skipLogging = false, requestId?: string): void {
  if (!skipLogging && requestId) {
    logHttpResponse(requestId, statusCode, data, context);
  }
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

/**
 * Helper to read request body
 */
async function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function main(): Promise<void> {
  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    // Attach request ID for correlation tracking
    const requestId = attachRequestId(req);

    handleCors(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', 'http://' + req.headers.host);
    const pathname = url.pathname;

    // Read request body for POST requests (but NOT for MCP endpoints, as the transport will read it)
    let requestBody = '';
    const isMcpRequest = pathname === '/mcp' || pathname.startsWith('/mcp/');
    if ((req.method === 'POST' || req.method === 'PUT') && !isMcpRequest) {
      requestBody = await readBody(req);
    }

    // Skip logging for health check endpoints
    const isHealthCheck = pathname === '/health';

    // Log all incoming requests (except health checks)
    if (!isHealthCheck && !isMcpRequest) {
      logHttpRequest(requestId, req, requestBody);
    }

    if (pathname === '/' || pathname === '/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'order-management-mcp',
        version: '1.0.0'
      }, 'Health Check', isHealthCheck, requestId);
      return;
    }

    // OAuth Protected Resource Metadata
    // https://datatracker.ietf.org/doc/html/rfc8414
    if (pathname === '/.well-known/oauth-protected-resource') {
      const baseUrl = `${url.protocol}//${req.headers.host}`;
      sendJson(res, 200, {
        resource: baseUrl,
        authorization_servers: [
          // In production, replace with your actual OAuth authorization server URL
          process.env.OAUTH_ISSUER || `${baseUrl}/oauth`
        ],
        scopes_supported: [
          'orders:read',
          'orders:write',
          'companies:read'
        ],
        bearer_methods_supported: ['header'],
        resource_documentation: `${baseUrl}/docs`,
        resource_signing_alg_values_supported: ['RS256', 'HS256']
      }, 'OAuth Protected Resource Metadata', false, requestId);
      return;
    }

    if (pathname === '/.well-known/oauth-authorization-server' ||
        pathname === '/.well-known/openid-configuration') {
      sendJson(res, 404, {
        error: 'not_found',
        message: 'OAuth endpoints not configured. Set up your OAuth provider.'
      }, 'OAuth Endpoint Not Configured', false, requestId);
      return;
    }

    if (pathname === '/mcp' || pathname.startsWith('/mcp/')) {
      const authHeader = req.headers.authorization;
      const authResult = validateToken(authHeader);

      if (!authResult.success || !authResult.user) {
        logAuth(requestId, false, undefined, authResult.error);
        res.setHeader('WWW-Authenticate', getAuthenticateHeader());
        sendJson(res, 401, {
          error: 'unauthorized',
          message: authResult.error
        }, 'MCP Authentication Failed', false, requestId);
        return;
      }

      const user = { id: authResult.user.id, name: authResult.user.name };

      // Log MCP request with user info
      logMcpRequest(requestId, req, user);
      logAuth(requestId, true, user);

      // Attach auth info with user to the request object
      // The transport will pass this through to tool handlers via authInfo parameter
      const reqWithAuth = req as typeof req & { auth?: {
        token: string;
        clientId: string;
        scopes: string[];
        extra: { user: User }
      }};

      reqWithAuth.auth = {
        token: authHeader || '',
        clientId: authResult.user.id,
        scopes: ['orders:read', 'orders:write', 'companies:read'],
        extra: { user: authResult.user }
      };

      // Handle DELETE requests for session termination
      if (req.method === 'DELETE') {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;
        if (sessionId) {
          // Clean up session state
          globalSessionStore.delete(sessionId);

          // Clean up transport
          const transport = transportStore.get(sessionId);
          if (transport) {
            await transport.close();
            transportStore.delete(sessionId);
          }

          sendJson(res, 200, { message: 'Session terminated' }, 'Session Terminated', false, requestId);
        } else {
          sendJson(res, 400, { error: 'Missing Mcp-Session-Id header' }, 'Missing Session ID', false, requestId);
        }
        return;
      }

      // Get or create transport for session
      // Check if this is a request with an existing session
      const existingSessionId = req.headers['mcp-session-id'] as string | undefined;
      let transport = existingSessionId ? transportStore.get(existingSessionId) : undefined;

      // Create new transport if needed
      if (!transport) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          enableJsonResponse: true,
          onsessioninitialized: async (sessionId: string) => {
            // Initialize session in session store
            globalSessionStore.initialize(sessionId, user.id);
            console.log(`[SESSION] Initialized session ${sessionId} for user ${user.name}`);

            // Store transport for this session
            transportStore.set(sessionId, transport!);
          },
          onsessionclosed: async (sessionId: string) => {
            // Clean up session state
            globalSessionStore.delete(sessionId);
            console.log(`[SESSION] Closed session ${sessionId}`);

            // Remove transport from store
            transportStore.delete(sessionId);
          }
        });
      }

      // Set up message interceptor for logging incoming MCP messages
      const originalOnMessage = transport.onmessage;
      transport.onmessage = (message, extra) => {
        // Log the incoming MCP protocol message
        try {
          logMcpProtocolMessage(requestId, 'incoming', JSON.stringify(message));
        } catch (err) {
          // Ignore logging errors
        }

        // Call the original handler
        if (originalOnMessage) {
          originalOnMessage(message, extra);
        }
      };

      // Set up interceptor for logging outgoing MCP messages (responses)
      const originalSend = transport.send.bind(transport);
      transport.send = async (message, options) => {
        // Log the outgoing MCP protocol message
        try {
          logMcpProtocolMessage(requestId, 'outgoing', JSON.stringify(message));
        } catch (err) {
          // Ignore logging errors
        }

        // Call the original send method
        return originalSend(message, options);
      };

      try {
        // Connect transport to server if this is a new transport
        if (!existingSessionId) {
          await globalMcpServer.connect(transport);
        }
        await transport.handleRequest(reqWithAuth, res);
      } catch (error) {
        logError(requestId, error, 'MCP Request Error');
        if (!res.headersSent) {
          sendJson(res, 500, { error: 'Internal server error' }, 'MCP Internal Error', false, requestId);
        }
      }
      // NOTE: We don't close the transport here - it persists for the session
      // Transport will be closed when:
      // 1. Client sends DELETE request to terminate session
      // 2. Session expires (handled by onsessionclosed callback)
      // 3. Server shuts down
      return;
    }

    sendJson(res, 404, { error: 'Not found' }, '404 Not Found', false, requestId);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    const enableLogging = process.env.ENABLE_LOGGING !== 'false';
    const structuredLogging = process.env.ENABLE_STRUCTURED_LOGGING === 'true';

    console.log('========================================');
    console.log('Order Management MCP Server');
    console.log('========================================');
    console.log('Server: http://0.0.0.0:' + PORT);
    console.log('MCP endpoint: http://0.0.0.0:' + PORT + '/mcp');
    console.log('Health check: http://0.0.0.0:' + PORT + '/health');
    console.log('OAuth metadata: http://0.0.0.0:' + PORT + '/.well-known/oauth-protected-resource');
    console.log('');
    console.log('Session Management: ENABLED');
    console.log('  Mode: Stateful with session-based company context');
    console.log('  Session TTL: 1 hour');
    console.log('');
    console.log('Logging: ' + (enableLogging ? 'ENABLED' : 'DISABLED'));
    console.log('  Format: ' + (structuredLogging ? 'JSON (structured)' : 'Human-readable'));
    console.log('  To disable: Set ENABLE_LOGGING=false');
    console.log('  For JSON format: Set ENABLE_STRUCTURED_LOGGING=true');
    console.log('');
    console.log('Enhanced logging features:');
    console.log('  ✓ Request correlation IDs');
    console.log('  ✓ Request timing/duration');
    console.log('  ✓ HTTP request/response logging');
    console.log('  ✓ MCP protocol message logging (JSON-RPC)');
    console.log('  ✓ MCP tool call and response logging');
    console.log('  ✓ Authentication event logging');
    console.log('  ✓ Session lifecycle logging');
    console.log('');
    console.log('Test with mock tokens:');
    console.log('  Authorization: Bearer mock_token_user_001  (owns Tech Gadgets Inc + Fashion Forward)');
    console.log('  Authorization: Bearer mock_token_user_002  (owns Home Essentials Co)');
    console.log('  Authorization: Bearer mock_token_user_003  (owns Tech Gadgets Inc + Home Essentials Co)');
    console.log('========================================');
  });

  // Graceful shutdown handler
  const shutdown = async () => {
    console.log('\n[SHUTDOWN] Cleaning up sessions and transports...');

    // Close all transports
    const sessionIds = Array.from(transportStore.keys());
    for (const sessionId of sessionIds) {
      const transport = transportStore.get(sessionId);
      if (transport) {
        try {
          await transport.close();
          console.log(`[SHUTDOWN] Closed transport for session ${sessionId}`);
        } catch (error) {
          console.error(`[SHUTDOWN] Error closing transport for session ${sessionId}:`, error);
        }
      }
    }
    transportStore.clear();

    // Shutdown session store
    globalSessionStore.shutdown();
    console.log('[SHUTDOWN] Session store shutdown complete');

    // Close HTTP server
    httpServer.close(() => {
      console.log('[SHUTDOWN] HTTP server closed');
      process.exit(0);
    });

    // Force exit after 10 seconds
    setTimeout(() => {
      console.error('[SHUTDOWN] Forced exit after timeout');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch(console.error);
