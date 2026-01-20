import { IncomingMessage } from 'node:http';

/**
 * Log MCP protocol messages (JSON-RPC format)
 */
export function logMcpProtocolMessage(requestId: string, direction: 'incoming' | 'outgoing', message: string): void {
  const enableLogging = process.env.ENABLE_LOGGING !== 'false';
  const structuredLogging = process.env.ENABLE_STRUCTURED_LOGGING === 'true';

  if (!enableLogging) return;

  try {
    const parsed = JSON.parse(message);

    if (structuredLogging) {
      console.log(JSON.stringify({
        level: 'debug',
        type: direction === 'incoming' ? 'mcp_protocol_request' : 'mcp_protocol_response',
        context: {
          requestId,
          timestamp: new Date().toISOString()
        },
        message: `MCP Protocol ${direction === 'incoming' ? 'Request' : 'Response'}`,
        data: parsed
      }));
    } else {
      const icon = direction === 'incoming' ? '📨' : '📬';
      const separator = '='.repeat(60);

      console.log(separator);
      console.log(`${icon} MCP PROTOCOL ${direction.toUpperCase()} ${icon}`);
      console.log(separator);
      console.log(`[${new Date().toISOString()}] ${direction === 'incoming' ? 'Incoming' : 'Outgoing'} MCP message`);
      console.log(`Request ID: ${requestId}`);

      if (parsed.method) {
        console.log(`Method: ${parsed.method}`);
      }

      if (parsed.id !== undefined) {
        console.log(`ID: ${parsed.id}`);
      }

      console.log('\nMessage:');
      console.log(JSON.stringify(parsed, null, 2));
      console.log(separator + '\n');
    }
  } catch (error) {
    // If not valid JSON, log as-is
    if (structuredLogging) {
      console.log(JSON.stringify({
        level: 'debug',
        type: direction === 'incoming' ? 'mcp_protocol_request' : 'mcp_protocol_response',
        context: {
          requestId,
          timestamp: new Date().toISOString()
        },
        message: `MCP Protocol ${direction === 'incoming' ? 'Request' : 'Response'} (raw)`,
        data: { raw: message }
      }));
    } else {
      const icon = direction === 'incoming' ? '📨' : '📬';
      const separator = '='.repeat(60);

      console.log(separator);
      console.log(`${icon} MCP PROTOCOL ${direction.toUpperCase()} (RAW) ${icon}`);
      console.log(separator);
      console.log(`[${new Date().toISOString()}]`);
      console.log(`Request ID: ${requestId}`);
      console.log('\nRaw message:');
      console.log(message);
      console.log(separator + '\n');
    }
  }
}

/**
 * Read the request body without consuming the stream
 * NOTE: This consumes the request stream, so it must be called BEFORE passing to MCP transport
 */
export async function readMcpBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      resolve(body);
    });
    req.on('error', reject);
  });
}
