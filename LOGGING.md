# Enhanced Logging Guide

## Overview

The Order Management MCP Server now includes comprehensive logging capabilities that provide full visibility into HTTP requests, responses, MCP protocol messages, tool calls, and more.

## Features

### 1. **Request Correlation IDs**
Every request is assigned a unique UUID that tracks it throughout its lifecycle:
- HTTP request → MCP request → Tool call → Tool response → HTTP response
- Makes it easy to trace a specific request through all log entries

### 2. **Request Timing**
Automatic tracking of request duration:
- Start time captured when request arrives
- Duration calculated and logged with the response
- Helps identify performance bottlenecks

### 3. **Structured Logging**
Two output formats available:
- **Human-readable** (default): Formatted with separators and icons for easy reading
- **JSON structured**: Machine-parseable format for log analysis tools

### 4. **MCP Protocol Message Logging**
See the actual JSON-RPC messages at the protocol level (both directions):
- **Incoming messages**: Complete JSON-RPC requests (initialize, tools/call, etc.)
- **Outgoing messages**: Complete JSON-RPC responses (results, errors)
- **Method and parameters**: See exactly what methods are called with what data
- **Message IDs**: Track request/response correlation at the protocol level
- Uses the transport's `onmessage` callback and `send()` method wrapper for non-intrusive interception

### 5. **MCP Tool Visibility**
See exactly what's happening at the MCP tool level:
- Tool call parameters (which tool was invoked with what arguments)
- Tool response data (complete structured responses)
- Error details if tools fail
- User context (which user invoked which tool)

### 6. **Authentication Logging**
Track authentication events:
- Successful authentications with user info
- Failed authentication attempts with error messages
- Token validation details

### 7. **Log Levels**
Appropriate log levels for different events:
- `info`: Normal operations (requests, responses, successful auth)
- `warn`: Authentication failures
- `error`: Errors and exceptions
- `debug`: Tool calls and MCP protocol details

## Configuration

### Environment Variables

#### `ENABLE_LOGGING`
Controls whether logging is enabled.
- **Default**: `true` (enabled)
- **To disable**: Set `ENABLE_LOGGING=false`

```bash
ENABLE_LOGGING=false node dist/index.js
```

#### `ENABLE_STRUCTURED_LOGGING`
Controls the output format.
- **Default**: `false` (human-readable format)
- **For JSON output**: Set `ENABLE_STRUCTURED_LOGGING=true`

```bash
ENABLE_STRUCTURED_LOGGING=true node dist/index.js
```

## Log Types

### HTTP Request Log
Logged when an HTTP request arrives (except health checks):

**Human-readable format:**
```
============================================================
📥 HTTP REQUEST 📥
============================================================
[2025-01-19T10:30:45.123Z] HTTP POST /mcp
Request ID: 550e8400-e29b-41d4-a935-446655440000
User: Alice Smith (user_001)

Data:
{
  "headers": {
    "authorization": "Bearer mock_token_user_001",
    "content-type": "application/json"
  },
  "body": "{...}"
}
============================================================
```

**JSON format:**
```json
{
  "level": "info",
  "type": "http_request",
  "context": {
    "requestId": "550e8400-e29b-41d4-a935-446655440000",
    "timestamp": "2025-01-19T10:30:45.123Z",
    "method": "POST",
    "url": "/mcp",
    "user": {
      "id": "user_001",
      "name": "Alice Smith"
    }
  },
  "message": "HTTP POST /mcp",
  "data": {
    "headers": {...},
    "body": "..."
  }
}
```

### HTTP Response Log
Logged when sending an HTTP response:

**Human-readable format:**
```
============================================================
📤 HTTP RESPONSE 📤
============================================================
[2025-01-19T10:30:45.456Z] HTTP Response 200
Request ID: 550e8400-e29b-41d4-a935-446655440000
Status: 200
Duration: 333ms

Data:
{
  "success": true
}
============================================================
```

### MCP Request Log
Logged when an MCP protocol request is received:

```
============================================================
📥 MCP REQUEST 📥
============================================================
[2025-01-19T10:30:45.123Z] MCP Request from Alice Smith
Request ID: 550e8400-e29b-41d4-a935-446655440000
User: Alice Smith (user_001)

Data:
{
  "headers": {...}
}
============================================================
```

### MCP Protocol Message Log
Logged using the transport's `onmessage` callback, showing the actual JSON-RPC message:

```
============================================================
📨 MCP PROTOCOL INCOMING 📨
============================================================
[2025-01-19T10:30:45.125Z] Incoming MCP message
Request ID: 550e8400-e29b-41d4-a935-446655440000
Method: tools/call
ID: 1

Message:
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "list_orders",
    "arguments": {
      "company_id": "company_001",
      "status": "pending",
      "limit": 50
    }
  }
}
============================================================
```

### MCP Protocol Response Log
Logged when the server sends a response back:

```
============================================================
📬 MCP PROTOCOL OUTGOING 📬
============================================================
[2025-01-19T10:30:45.260Z] Outgoing MCP message
Request ID: 550e8400-e29b-41d4-a935-446655440000
ID: 1

Message:
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Found 3 order(s) with status \"pending\" for **Tech Gadgets Inc**..."
      }
    ],
    "isError": false
  }
}
============================================================
```

This gives you complete visibility into:
- **Incoming**: The exact JSON-RPC method being called (`initialize`, `tools/call`, `tools/list`, etc.)
- **Incoming**: All parameters being passed
- **Outgoing**: The complete response with results or errors
- **Both**: Message IDs for request/response correlation
- **Both**: The complete protocol-level message structure

### MCP Tool Call Log
Logged when an MCP tool is invoked:

```
============================================================
🔧 MCP TOOL CALL 🔧
============================================================
[2025-01-19T10:30:45.200Z] MCP Tool: list_orders
Request ID: tool-call-1737285045200
User: Alice Smith (user_001)

Data:
{
  "tool": "list_orders",
  "parameters": {
    "company_id": "company_001",
    "status": "pending",
    "limit": 50
  }
}
============================================================
```

### MCP Tool Response Log
Logged when a tool completes (success or failure):

**Success:**
```
============================================================
📤 MCP RESPONSE 📤
============================================================
[2025-01-19T10:30:45.250Z] MCP Tool list_orders completed
Request ID: tool-call-1737285045200

Data:
{
  "content": [...],
  "structuredContent": {
    "orders": [...],
    "count": 3
  }
}
============================================================
```

**Failure:**
```
============================================================
❌ MCP RESPONSE ❌
============================================================
[2025-01-19T10:30:45.250Z] MCP Tool list_orders failed
Request ID: tool-call-1737285045200

Data:
{
  "error": "User context not found in auth info",
  "stack": "Error: User context not found in auth info\n    at ..."
}
============================================================
```

### Authentication Log
Logged for auth attempts:

**Success:**
```
============================================================
🔐 AUTH 🔐
============================================================
[2025-01-19T10:30:45.150Z] Authentication successful: Alice Smith
Request ID: 550e8400-e29b-41d4-a935-446655440000
User: Alice Smith (user_001)
============================================================
```

**Failure:**
```
============================================================
🔐 AUTH 🔐
============================================================
[2025-01-19T10:30:45.150Z] Authentication failed: Invalid token
Request ID: 550e8400-e29b-41d4-a935-446655440000

Data:
{
  "error": "Invalid token"
}
============================================================
```

### Error Log
Logged when errors occur:

```
============================================================
❌ ERROR ❌
============================================================
[2025-01-19T10:30:45.300Z] MCP Request Error
Request ID: 550e8400-e29b-41d4-a935-446655440000

Data:
{
  "message": "Internal server error",
  "stack": "Error: Internal server error\n    at ...",
  "name": "Error"
}
============================================================
```

## Example: Complete Request Flow

When a user calls the `list_orders` tool, you'll see this complete sequence:

1. **MCP Request** - Initial HTTP request to `/mcp` endpoint
2. **Auth Success** - User authenticated successfully
3. **MCP Protocol Incoming** - The actual JSON-RPC request showing `tools/call` with parameters
4. **Tool Call** - `list_orders` invoked with parameters (from our wrapper)
5. **Tool Response** - Tool completed with order data (from our wrapper)
6. **MCP Protocol Outgoing** - The JSON-RPC response with results

All entries share request IDs for easy correlation.

**Example complete flow:**
```
============================================================
📥 MCP REQUEST 📥
[2025-01-19T10:30:45.123Z] MCP Request from Alice Smith
Request ID: 550e8400-e29b-41d4-a935-446655440000
============================================================

============================================================
🔐 AUTH 🔐
[2025-01-19T10:30:45.124Z] Authentication successful: Alice Smith
Request ID: 550e8400-e29b-41d4-a935-446655440000
============================================================

============================================================
📨 MCP PROTOCOL INCOMING 📨
[2025-01-19T10:30:45.125Z] Incoming MCP message
Request ID: 550e8400-e29b-41d4-a935-446655440000
Method: tools/call

Message:
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "list_orders",
    "arguments": {
      "company_id": "company_001",
      "status": "pending"
    }
  }
}
============================================================

============================================================
🔧 MCP TOOL CALL 🔧
[2025-01-19T10:30:45.200Z] MCP Tool: list_orders
Request ID: tool-call-1737285045200
User: Alice Smith (user_001)

Data:
{
  "tool": "list_orders",
  "parameters": {
    "company_id": "company_001",
    "status": "pending",
    "limit": 50
  }
}
============================================================

============================================================
📤 MCP RESPONSE 📤
[2025-01-19T10:30:45.250Z] MCP Tool list_orders completed
Request ID: tool-call-1737285045200

Data:
{
  "content": [...],
  "structuredContent": {
    "orders": [...],
    "count": 3
  }
}
============================================================

============================================================
📬 MCP PROTOCOL OUTGOING 📬
[2025-01-19T10:30:45.260Z] Outgoing MCP message
Request ID: 550e8400-e29b-41d4-a935-446655440000
ID: 1

Message:
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Found 3 order(s)..."
      }
    ]
  }
}
============================================================
```

## Use Cases

### Development & Debugging
Use human-readable format (default) to see what's happening:
```bash
node dist/index.js
```

### Production Monitoring
Use JSON format for log aggregation tools (Datadog, Splunk, etc.):
```bash
ENABLE_STRUCTURED_LOGGING=true node dist/index.js
```

### Disable Logging
For performance testing or minimal output:
```bash
ENABLE_LOGGING=false node dist/index.js
```

### Trace a Specific Request
1. Find the request ID in the logs
2. Search/filter logs by that request ID
3. See the complete flow from request to response

## Performance Considerations

- Logging has minimal overhead when disabled (`ENABLE_LOGGING=false`)
- Request timing data is automatically cleaned up after each request
- Large request/response bodies are truncated (max 1000 chars in logs)
- Health check endpoints are never logged to reduce noise

## Tips

1. **Always check the Request ID** - It's your key to tracing requests
2. **Look at Duration** - Helps identify slow operations
3. **Check Tool Parameters** - See exactly what the LLM is requesting
4. **Examine Tool Responses** - Understand what data was returned
5. **Use JSON format for production** - Easier to parse and analyze programmatically
