import { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';

/**
 * Structured logging utility for enhanced request/response visibility
 * Supports correlation IDs, timing information, and MCP protocol message logging
 */

export interface LogContext {
  requestId: string;
  timestamp: string;
  method?: string;
  url?: string;
  statusCode?: number;
  duration?: number;
  user?: {
    id: string;
    name: string;
  };
}

export interface StructuredLog {
  level: 'info' | 'warn' | 'error' | 'debug';
  type: 'http_request' | 'http_response' | 'mcp_request' | 'mcp_response' | 'mcp_tool_call' | 'auth' | 'error';
  context: LogContext;
  message: string;
  data?: unknown;
}

const ENABLE_LOGGING = process.env.ENABLE_LOGGING !== 'false';
const ENABLE_STRUCTURED_LOGGING = process.env.ENABLE_STRUCTURED_LOGGING === 'true'; // Default false for backward compatibility

// Store request start times for duration calculation
const requestTimings = new Map<string, number>();

/**
 * Generate a unique request ID
 */
export function generateRequestId(): string {
  return randomUUID();
}

/**
 * Format log output based on structured logging preference
 */
function outputLog(log: StructuredLog): void {
  if (!ENABLE_LOGGING) return;

  if (ENABLE_STRUCTURED_LOGGING) {
    // JSON structured output for parsing/analysis
    console.log(JSON.stringify(log));
  } else {
    // Human-readable formatted output
    const icon = getLogIcon(log.level, log.type);
    const header = `\n${icon} ${log.type.toUpperCase().replace(/_/g, ' ')} ${icon}`;
    const separator = '='.repeat(60);

    console.log(separator);
    console.log(header);
    console.log(separator);
    console.log(`[${log.context.timestamp}] ${log.message}`);
    console.log(`Request ID: ${log.context.requestId}`);

    if (log.context.method && log.context.url) {
      console.log(`${log.context.method} ${log.context.url}`);
    }

    if (log.context.statusCode !== undefined) {
      console.log(`Status: ${log.context.statusCode}`);
    }

    if (log.context.duration !== undefined) {
      console.log(`Duration: ${log.context.duration}ms`);
    }

    if (log.context.user) {
      console.log(`User: ${log.context.user.name} (${log.context.user.id})`);
    }

    if (log.data) {
      console.log('\nData:');
      console.log(JSON.stringify(log.data, null, 2));
    }

    console.log(separator + '\n');
  }
}

function getLogIcon(level: string, type: string): string {
  if (type === 'error') return '❌';
  if (type.includes('response')) return '📤';
  if (type.includes('request')) return '📥';
  if (type.includes('tool')) return '🔧';
  if (type === 'auth') return '🔐';
  return '📝';
}

/**
 * Start timing a request
 */
export function startRequestTiming(requestId: string): void {
  requestTimings.set(requestId, Date.now());
}

/**
 * Get request duration and clean up timing data
 */
export function getRequestDuration(requestId: string): number | undefined {
  const startTime = requestTimings.get(requestId);
  if (startTime) {
    requestTimings.delete(requestId);
    return Date.now() - startTime;
  }
  return undefined;
}

/**
 * Log HTTP request
 */
export function logHttpRequest(
  requestId: string,
  req: IncomingMessage,
  body?: string,
  user?: { id: string; name: string }
): void {
  const log: StructuredLog = {
    level: 'info',
    type: 'http_request',
    context: {
      requestId,
      timestamp: new Date().toISOString(),
      method: req.method,
      url: req.url,
      user
    },
    message: `HTTP ${req.method} ${req.url}`,
    data: {
      headers: req.headers,
      body: body ? (body.length > 1000 ? body.substring(0, 1000) + '... (truncated)' : body) : undefined
    }
  };

  outputLog(log);
}

/**
 * Log HTTP response
 */
export function logHttpResponse(
  requestId: string,
  statusCode: number,
  data: unknown,
  context?: string
): void {
  const duration = getRequestDuration(requestId);

  const log: StructuredLog = {
    level: statusCode >= 400 ? 'error' : 'info',
    type: 'http_response',
    context: {
      requestId,
      timestamp: new Date().toISOString(),
      statusCode,
      duration
    },
    message: context || `HTTP Response ${statusCode}`,
    data
  };

  outputLog(log);
}

/**
 * Log MCP request (protocol level)
 */
export function logMcpRequest(
  requestId: string,
  req: IncomingMessage,
  user?: { id: string; name: string }
): void {
  const log: StructuredLog = {
    level: 'info',
    type: 'mcp_request',
    context: {
      requestId,
      timestamp: new Date().toISOString(),
      method: req.method,
      url: req.url,
      user
    },
    message: `MCP Request from ${user?.name || 'unknown'}`,
    data: {
      headers: req.headers,
      note: 'Body will be parsed by MCP transport'
    }
  };

  outputLog(log);
}

/**
 * Log MCP tool call (when a tool is invoked)
 */
export function logMcpToolCall(
  requestId: string,
  toolName: string,
  params: unknown,
  user?: { id: string; name: string }
): void {
  const log: StructuredLog = {
    level: 'debug',
    type: 'mcp_tool_call',
    context: {
      requestId,
      timestamp: new Date().toISOString(),
      user
    },
    message: `MCP Tool: ${toolName}`,
    data: {
      tool: toolName,
      parameters: params
    }
  };

  outputLog(log);
}

/**
 * Log MCP tool response
 */
export function logMcpToolResponse(
  requestId: string,
  toolName: string,
  response: unknown,
  error?: Error
): void {
  const log: StructuredLog = {
    level: error ? 'error' : 'debug',
    type: 'mcp_response',
    context: {
      requestId,
      timestamp: new Date().toISOString()
    },
    message: error ? `MCP Tool ${toolName} failed` : `MCP Tool ${toolName} completed`,
    data: error ? { error: error.message, stack: error.stack } : response
  };

  outputLog(log);
}

/**
 * Log authentication events
 */
export function logAuth(
  requestId: string,
  success: boolean,
  user?: { id: string; name: string },
  error?: string
): void {
  const log: StructuredLog = {
    level: success ? 'info' : 'warn',
    type: 'auth',
    context: {
      requestId,
      timestamp: new Date().toISOString(),
      user
    },
    message: success ? `Authentication successful: ${user?.name}` : `Authentication failed: ${error}`,
    data: success ? undefined : { error }
  };

  outputLog(log);
}

/**
 * Log errors
 */
export function logError(
  requestId: string,
  error: Error | unknown,
  context?: string
): void {
  const log: StructuredLog = {
    level: 'error',
    type: 'error',
    context: {
      requestId,
      timestamp: new Date().toISOString()
    },
    message: context || 'Error occurred',
    data: error instanceof Error ? {
      message: error.message,
      stack: error.stack,
      name: error.name
    } : { error }
  };

  outputLog(log);
}

/**
 * Store request ID in the request object for use throughout the request lifecycle
 */
export function attachRequestId(req: IncomingMessage): string {
  const requestId = generateRequestId();
  (req as any).requestId = requestId;
  startRequestTiming(requestId);
  return requestId;
}

/**
 * Get request ID from the request object
 */
export function getRequestId(req: IncomingMessage): string {
  return (req as any).requestId || 'unknown';
}
