#!/bin/bash

# Test the initialize request to the MCP server
# This simulates what ChatGPT sends

echo "Testing MCP initialize request..."
echo ""

# Use a mock token (user_001)
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "Authorization: Bearer mock_token_user_001" \
  -d '{"jsonrpc":"2.0","method":"initialize","id":1,"params":{"protocolVersion":"2025-03-26","capabilities":{"experimental":{"openai/visibility":{"enabled":true}}},"clientInfo":{"name":"openai-mcp","version":"1.0.0"}}}' \
  | jq '.'

echo ""
echo "Now testing tools/list to see which tools are available..."
echo ""

curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -H "Authorization: Bearer mock_token_user_001" \
  -d '{"jsonrpc":"2.0","method":"tools/list","id":2}' \
  | jq '.'
