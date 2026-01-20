# Order Management MCP Server

An MCP (Model Context Protocol) server for managing orders across multiple companies, designed as a custom app for ChatGPT using the OpenAI Apps SDK.

## Features

- **Multi-company support**: Users can own/access multiple companies
- **Stateless design**: Each tool call includes the company_id, enabling parallel conversations for different companies
- **OAuth authentication**: All tools require authentication via Bearer token
- **Order management tools**:
  - `list_companies` - View all companies you have access to
  - `list_orders` - List orders for a specific company
  - `get_order` - Get detailed information about a specific order
  - `update_order_status` - Change order status with validation

## Stateless Architecture

This server uses a **stateless design** where `company_id` is required on every order-related operation. This approach:

- ✅ Supports parallel ChatGPT conversations for different companies
- ✅ Is horizontally scalable (no shared session state)
- ✅ Works perfectly with ChatGPT's context management
- ✅ Is easier to debug and reason about

## Project Structure

```
order-management-mcp/
├── src/
│   ├── index.ts        # Main MCP server and HTTP handling
│   ├── types.ts        # TypeScript type definitions
│   ├── mock-data.ts    # Sample data for testing
│   └── auth.ts         # OAuth token validation
├── package.json
├── tsconfig.json
├── Dockerfile
├── fly.toml            # Fly.io deployment config
└── README.md
```

## Quick Start

### Prerequisites

- Node.js 20+
- npm or yarn

### Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Build the project**:
   ```bash
   npm run build
   ```

3. **Start the server**:
   ```bash
   npm start
   ```

   Or for development with auto-reload:
   ```bash
   npm run dev
   ```

4. **Test the server**:
   ```bash
   # Health check
   curl http://localhost:3000/health

   # Test MCP endpoint with mock token
   curl -X POST http://localhost:3000/mcp \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer mock_token_user_001" \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

### Mock Users for Testing

The server includes mock data for testing:

| Token | User | Companies |
|-------|------|-----------|
| `mock_token_user_001` | John Smith | Tech Gadgets Inc (company_001), Fashion Forward (company_002) |
| `mock_token_user_002` | Jane Doe | Home Essentials Co (company_003) |
| `mock_token_user_003` | Bob Wilson | Tech Gadgets Inc (company_001), Home Essentials Co (company_003) |

## Deployment to Fly.io

### First-time Setup

1. **Install Fly CLI**:
   ```bash
   # macOS
   brew install flyctl

   # Windows
   powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"

   # Linux
   curl -L https://fly.io/install.sh | sh
   ```

2. **Login to Fly.io**:
   ```bash
   fly auth login
   ```

3. **Create the app**:
   ```bash
   fly apps create order-management-mcp
   ```

4. **Set secrets** (for production JWT validation):
   ```bash
   fly secrets set JWT_SECRET=your-secure-secret-key
   ```

5. **Deploy**:
   ```bash
   fly deploy
   ```

### Subsequent Deployments

```bash
fly deploy
```

## API Reference

### Tools

#### `list_companies`
Lists all companies the authenticated user has access to.

**Input**: None

**Output**:
```json
{
  "companies": [
    {
      "id": "company_001",
      "name": "Tech Gadgets Inc",
      "slug": "tech-gadgets",
      "industry": "Electronics",
      "createdAt": "2023-01-15T10:00:00Z"
    }
  ],
  "count": 1
}
```

#### `list_orders`
Lists orders for a specific company.

**Input**:
```json
{
  "company_id": "company_001",
  "status": "pending",
  "limit": 50
}
```

**Output**:
```json
{
  "orders": [
    {
      "id": "order_001",
      "orderNumber": "TG-2024-0001",
      "customerName": "Alice Johnson",
      "status": "processing",
      "totalAmount": 231.34,
      "currency": "USD",
      "createdAt": "2024-01-10T08:30:00Z"
    }
  ],
  "count": 1,
  "companyId": "company_001",
  "companyName": "Tech Gadgets Inc"
}
```

#### `get_order`
Gets detailed information about a specific order.

**Input**:
```json
{
  "company_id": "company_001",
  "order_id": "order_001"
}
```

**Output**: Full order object with customer details, items, shipping address, etc.

#### `update_order_status`
Updates the status of an order with validation.

**Input**:
```json
{
  "company_id": "company_001",
  "order_id": "order_001",
  "new_status": "shipped",
  "notes": "Shipped via FedEx"
}
```

**Valid Status Transitions**:
- `pending` → `confirmed`, `cancelled`
- `confirmed` → `processing`, `cancelled`
- `processing` → `shipped`, `cancelled`
- `shipped` → `delivered`
- `delivered` → `refunded`
- `cancelled` → (terminal)
- `refunded` → (terminal)

## Example ChatGPT Conversation

```
User: Show me my companies

ChatGPT: [calls list_companies]
You have access to 2 companies:
- Tech Gadgets Inc (ID: company_001)
- Fashion Forward (ID: company_002)

User: List pending orders for Tech Gadgets

ChatGPT: [calls list_orders with company_id="company_001", status="pending"]
Found 1 pending order for Tech Gadgets Inc:
- TG-2024-0003: Sarah Williams - PENDING - USD 151.76

User: Show me the details of that order

ChatGPT: [calls get_order with company_id="company_001", order_id="order_003"]
[Shows full order details...]

User: Confirm that order

ChatGPT: [calls update_order_status with company_id="company_001", order_id="order_003", new_status="confirmed"]
Order TG-2024-0003 status updated from "pending" to "confirmed".
```

## Connecting to ChatGPT

### 1. Set Up OAuth Provider

Before connecting to ChatGPT, you need an OAuth 2.1 provider. Options include:
- Auth0
- Okta
- Clerk
- Custom implementation

Your OAuth provider must support:
- Dynamic Client Registration (DCR)
- PKCE
- Standard OIDC discovery endpoints

### 2. Configure Discovery Endpoints

Add these endpoints to your server (or OAuth provider):

```
/.well-known/oauth-protected-resource
/.well-known/oauth-authorization-server
/.well-known/openid-configuration
```

### 3. Create ChatGPT Connector

1. Go to ChatGPT Developer Settings
2. Create a new connector
3. Enter your MCP server URL: `https://your-app.fly.dev/mcp`
4. Configure OAuth settings

## Security Considerations

1. **Token Validation**: Always validate OAuth tokens on every request
2. **Company Access**: Verify user has access to company before any operation
3. **Input Validation**: Uses Zod schemas for all tool inputs
4. **Status Transitions**: Enforces valid state machine transitions
5. **Audit Logging**: Log all state-changing operations (implement in production)

## Extending the Server

### Adding Real Database

Replace the mock data in `mock-data.ts` with actual database queries:

```typescript
// Example with Prisma
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function getOrdersByCompany(companyId: string) {
  return prisma.order.findMany({
    where: { companyId },
    include: { customer: true, items: true }
  });
}
```

### Adding More Tools

Register new tools in `index.ts`:

```typescript
server.tool(
  'cancel_order',
  'Cancels an order and initiates refund process.',
  {
    company_id: z.string().describe('The company ID'),
    order_id: z.string().describe('The order ID'),
    reason: z.string().describe('Cancellation reason')
  },
  async ({ company_id, order_id, reason }) => {
    // Implementation
  }
);
```

## License

MIT
