# API Documentation Intelligence

## Overview

The API Documentation Intelligence feature is a specialized tool that automatically discovers, crawls, and organizes API documentation into a structured, machine-readable format optimized for downstream LLM consumption. This enables reliable API integration by providing comprehensive context about authentication, endpoints, errors, webhooks, rate limits, and usage patterns.

## Features

- **Smart Discovery**: Automatically resolves queries like "Stripe API documentation" to the correct documentation URL
- **Comprehensive Crawling**: Uses Firecrawl to deeply crawl API documentation sites
- **Intelligent Parsing**: Extracts and organizes content into structured sections
- **Machine-Readable Output**: Returns JSON with stable keys optimized for LLM consumption
- **Source Traceability**: Includes references to all source URLs used

## Usage

### Basic Example with Query

```typescript
{
  "tool": "api_doc_context",
  "params": {
    "query": "Stripe API documentation"
  }
}
```

### Example with Direct URL

```typescript
{
  "tool": "api_doc_context",
  "params": {
    "base_url": "https://docs.stripe.com/api"
  }
}
```

### Advanced Example with All Parameters

```typescript
{
  "tool": "api_doc_context",
  "params": {
    "query": "Notion API documentation",
    "depth": "advanced",
    "max_pages": 50
  }
}
```

## Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `query` | string | No* | - | Search query for API documentation (e.g., "Stripe API documentation") |
| `base_url` | string | No* | - | Direct URL to API documentation (e.g., "https://docs.stripe.com/api") |
| `depth` | string | No | `"basic"` | Crawl depth: `"basic"` (faster, ~20 pages) or `"advanced"` (comprehensive, ~50 pages) |
| `max_pages` | number | No | - | Maximum pages to crawl (overrides depth defaults) |

*Either `query` or `base_url` must be provided

## Output Structure

The tool returns a comprehensive `ApiDocContextResult` object with the following structure:

```typescript
{
  "overview": "High-level description of the API",

  "auth": {
    "methods": ["API Key", "Bearer Token", "OAuth"],
    "details": "Detailed authentication information..."
  },

  "base_urls": {
    "production": "https://api.example.com",
    "sandbox": "https://sandbox-api.example.com"
  },

  "rate_limits": {
    "details": "Rate limiting information...",
    "quotas": {}
  },

  "endpoints": {
    "general": [
      {
        "method": "GET",
        "path": "/v1/customers",
        "purpose": "Retrieve customer information"
      }
    ]
  },

  "error_handling": {
    "common_errors": [
      {
        "code": "401",
        "message": "Unauthorized - Invalid API key"
      }
    ],
    "details": "Error handling details..."
  },

  "webhooks": {
    "event_types": ["customer.created", "payment.succeeded"],
    "security": "Webhook security information..."
  },

  "pagination": {
    "type": "cursor",
    "details": "Pagination implementation details..."
  },

  "versioning": {
    "current_version": "v1",
    "details": "Versioning and deprecation information..."
  },

  "usage_notes": [
    "Important implementation notes...",
    "Best practices..."
  ],

  "source_refs": [
    {
      "url": "https://docs.example.com/api",
      "role": "overview, auth"
    }
  ],

  "metadata": {
    "total_pages_crawled": 15,
    "successful_extractions": 14,
    "failed_urls": ["https://docs.example.com/broken-link"],
    "extraction_depth": "basic"
  },

  "source_provider": "api_doc_context"
}
```

## How It Works

### 1. URL Resolution

If a `query` is provided instead of a `base_url`, the tool:
- Adds "API documentation" to the query if not present
- Searches using available web search providers
- Prioritizes URLs containing keywords like 'docs', 'api', 'developer', 'reference'

### 2. Documentation Crawling

Using Firecrawl's crawl mode:
- **Basic depth**: Crawls up to 20 pages with depth 1
- **Advanced depth**: Crawls up to 50 pages with depth 3
- Respects robots.txt and site constraints
- Extracts content in markdown format

### 3. Content Parsing

The tool intelligently identifies sections by keywords:
- **Overview**: "overview", "introduction", "getting started"
- **Authentication**: "authentication", "auth", "api key", "oauth"
- **Endpoints**: "endpoint", "api reference", HTTP methods
- **Errors**: "error", "status code", "exception"
- **Webhooks**: "webhook", "event", "callback"
- **Pagination**: "pagination", "cursor", "offset"
- **Versioning**: "version", "deprecation", "changelog"
- **Rate Limits**: "rate limit", "throttle", "quota"

### 4. Structured Output

Content is organized into a structured format with:
- Extracted authentication methods
- Parsed HTTP endpoints with methods and paths
- Common error codes and messages
- Webhook event types
- Pagination patterns
- Base URLs for different environments
- Usage notes and best practices

## Error Handling

The tool handles various error scenarios:

### Invalid Input
```json
{
  "error": "Either query or base_url must be provided"
}
```

### Inaccessible Domain
```json
{
  "overview": "Failed to extract API documentation context",
  "error_handling": {
    "common_errors": [{
      "code": "EXTRACTION_ERROR",
      "message": "Failed to crawl API documentation: HTTP 403"
    }]
  }
}
```

### No Results Found
```json
{
  "overview": "Failed to extract API documentation context",
  "error_handling": {
    "common_errors": [{
      "code": "EXTRACTION_ERROR",
      "message": "No documentation found for query: Unknown API"
    }]
  }
}
```

## Requirements

### Required Dependencies
- **Firecrawl**: Must have `FIRECRAWL_API_KEY` configured
- The tool will not be available without Firecrawl

### Optional Dependencies
- **Web Search Provider**: Required only if using `query` instead of `base_url`
  - Supports: Tavily, Brave, Kagi, or Exa
  - If no search provider is available, you must provide `base_url` directly

## Use Cases

### 1. LLM Integration Planning
Extract comprehensive API context to help LLMs write integration code:
```typescript
{
  "query": "Twilio API documentation",
  "depth": "advanced"
}
```

### 2. API Comparison
Quickly compare authentication methods and endpoints across APIs:
```typescript
// First API
{ "query": "Stripe API documentation" }

// Second API
{ "query": "Square API documentation" }
```

### 3. Documentation Audit
Identify missing information or inconsistencies:
```typescript
{
  "base_url": "https://api.company.com/docs",
  "depth": "advanced"
}
```

### 4. Developer Onboarding
Generate comprehensive API guides for new developers:
```typescript
{
  "query": "GitHub REST API documentation",
  "depth": "advanced",
  "max_pages": 100
}
```

## Best Practices

1. **Start with Basic Depth**: Use `"basic"` depth for initial exploration
2. **Use Direct URLs**: When known, `base_url` is faster than query-based discovery
3. **Monitor Rate Limits**: Be mindful of Firecrawl API rate limits when using advanced depth
4. **Cache Results**: Cache the output to avoid repeated crawls
5. **Verify Sources**: Check `source_refs` to validate data completeness

## Limitations

1. **Dynamic Content**: JavaScript-rendered content may not be fully captured
2. **Authentication Required**: Cannot access documentation behind authentication
3. **Rate Limiting**: Subject to Firecrawl rate limits
4. **Parsing Accuracy**: Complex or non-standard documentation may not parse perfectly
5. **Language Support**: Currently optimized for English documentation

## Examples

### Example 1: Stripe API

**Input:**
```json
{
  "query": "Stripe API documentation",
  "depth": "basic"
}
```

**Key Output Sections:**
- Authentication: API Key, Bearer Token
- Base URLs: https://api.stripe.com
- Endpoints: Customer creation, payment processing, subscriptions
- Webhooks: payment_intent.succeeded, customer.created
- Error Codes: 400, 401, 402, 404, 429, 500

### Example 2: Notion API

**Input:**
```json
{
  "base_url": "https://developers.notion.com/reference",
  "depth": "advanced"
}
```

**Key Output Sections:**
- Authentication: OAuth 2.0, Internal Integration Token
- Endpoints: Databases, pages, blocks, users
- Pagination: Cursor-based pagination
- Rate Limits: 3 requests per second

### Example 3: OpenAI API

**Input:**
```json
{
  "query": "OpenAI API documentation",
  "depth": "advanced"
}
```

**Key Output Sections:**
- Authentication: Bearer Token (API key)
- Endpoints: Chat completions, embeddings, fine-tuning
- Streaming: Server-sent events support
- Models: Available models and capabilities

## Troubleshooting

### Issue: "No search provider available"
**Solution**: Either:
- Configure a web search provider (TAVILY_API_KEY, BRAVE_API_KEY, etc.)
- Use `base_url` instead of `query`

### Issue: "All crawled pages failed"
**Solution**:
- Verify the URL is accessible
- Check if the site blocks automated crawlers
- Try a different section of the documentation

### Issue: "Rate limit exceeded"
**Solution**:
- Wait for the rate limit to reset
- Use `"basic"` depth instead of `"advanced"`
- Reduce `max_pages` if specified

### Issue: Incomplete endpoint data
**Solution**:
- Use `"advanced"` depth for more comprehensive coverage
- Check if documentation uses non-standard formatting
- Verify `source_refs` to see which pages were crawled

## Future Enhancements

Potential improvements for future versions:

1. **Schema Extraction**: Automatically extract OpenAPI/Swagger schemas
2. **Code Generation**: Generate SDK code based on extracted context
3. **Multi-Language Support**: Better parsing for non-English documentation
4. **Interactive Elements**: Handle interactive API explorers
5. **Version Comparison**: Compare different API versions
6. **Custom Parsing Rules**: Allow custom extraction rules per domain
7. **Incremental Updates**: Update cached documentation with only changed pages

## Contributing

To extend or modify the API Documentation Intelligence feature:

1. **Types**: Edit `src/common/types.ts` for new fields
2. **Parser**: Modify `src/providers/specialized/api_doc_intelligence.ts`
3. **Tests**: Add tests for new extraction patterns
4. **Documentation**: Update this file with new capabilities

## License

This feature is part of mcp-omnisearch and follows the same MIT license.
