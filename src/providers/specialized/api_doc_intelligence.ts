import {
	ApiDocContextProvider,
	ApiDocContextResult,
	ErrorType,
	ProviderError,
	SearchProvider,
} from '../../common/types.js';
import {
	handle_provider_error,
	is_valid_url,
	retry_with_backoff,
} from '../../common/utils.js';
import {
	UnifiedFirecrawlProvider,
	type UnifiedFirecrawlProcessingProvider,
} from '../unified/firecrawl_process.js';
import { UnifiedWebSearchProvider } from '../unified/web_search.js';

interface ParsedContent {
	url: string;
	content: string;
	sections: {
		overview?: string[];
		auth?: string[];
		endpoints?: string[];
		errors?: string[];
		webhooks?: string[];
		pagination?: string[];
		versioning?: string[];
		rate_limits?: string[];
		examples?: string[];
	};
}

export class ApiDocIntelligenceProvider
	implements ApiDocContextProvider
{
	name = 'api_doc_context';
	description =
		'Extract comprehensive API documentation context. Discovers, crawls, and organizes API documentation into a structured, machine-readable format optimized for downstream LLM consumption. Includes authentication, endpoints, errors, webhooks, pagination, rate limits, and usage patterns.';

	private web_search_provider?: SearchProvider;
	private firecrawl_provider?: UnifiedFirecrawlProcessingProvider;

	constructor() {
		// Initialize dependencies
		try {
			this.web_search_provider = new UnifiedWebSearchProvider();
		} catch {
			// Web search is optional - we can work with direct URLs
		}

		try {
			this.firecrawl_provider = new UnifiedFirecrawlProvider();
		} catch (error) {
			// Firecrawl is required
			throw new ProviderError(
				ErrorType.PROVIDER_ERROR,
				'Firecrawl is required for API documentation intelligence',
				this.name,
			);
		}
	}

	async extract_api_context(
		query?: string,
		base_url?: string,
		depth: 'basic' | 'advanced' = 'basic',
		max_pages?: number,
	): Promise<ApiDocContextResult> {
		const operation = async () => {
			// Validate input
			if (!query && !base_url) {
				throw new ProviderError(
					ErrorType.INVALID_INPUT,
					'Either query or base_url must be provided',
					this.name,
				);
			}

			// Step 1: Resolve to documentation URL
			const doc_url = await this.resolve_doc_url(query, base_url);

			// Step 2: Crawl the documentation
			const crawled_content = await this.crawl_documentation(
				doc_url,
				depth,
				max_pages,
			);

			// Step 3: Parse and organize content
			const organized_content =
				this.parse_content(crawled_content);

			// Step 4: Extract structured API context
			const api_context =
				this.extract_structured_context(organized_content);

			// Step 5: Add metadata
			return {
				...api_context,
				metadata: {
					total_pages_crawled: crawled_content.raw_contents?.length,
					successful_extractions:
						crawled_content.metadata.successful_extractions,
					failed_urls: crawled_content.metadata.failed_urls,
					extraction_depth: depth,
				},
				source_provider: this.name,
			};
		};

		try {
			return await retry_with_backoff(operation);
		} catch (error) {
			return this.create_error_result(error);
		}
	}

	private async resolve_doc_url(
		query?: string,
		base_url?: string,
	): Promise<string> {
		// If base_url is provided and valid, use it
		if (base_url) {
			if (!is_valid_url(base_url)) {
				throw new ProviderError(
					ErrorType.INVALID_INPUT,
					`Invalid URL provided: ${base_url}`,
					this.name,
				);
			}
			return base_url;
		}

		// Otherwise, use query to discover the documentation URL
		if (!query) {
			throw new ProviderError(
				ErrorType.INVALID_INPUT,
				'Query is required when base_url is not provided',
				this.name,
			);
		}

		if (!this.web_search_provider) {
			throw new ProviderError(
				ErrorType.PROVIDER_ERROR,
				'Web search is required to resolve query to URL, but no search provider is available. Please provide base_url instead.',
				this.name,
			);
		}

		// Search for API documentation
		const search_query = query.includes('documentation')
			? query
			: `${query} API documentation`;

		try {
			const search_results =
				await this.web_search_provider.search({
					query: search_query,
					limit: 5,
				});

			if (search_results.length === 0) {
				throw new ProviderError(
					ErrorType.PROVIDER_ERROR,
					`No documentation found for query: ${query}`,
					this.name,
				);
			}

			// Look for the most relevant documentation URL
			// Prioritize URLs with 'docs', 'api', 'developer', 'reference' in them
			const doc_keywords = [
				'docs',
				'api',
				'developer',
				'reference',
				'documentation',
			];
			const best_result =
				search_results.find((result) =>
					doc_keywords.some((keyword) =>
						result.url.toLowerCase().includes(keyword),
					),
				) || search_results[0];

			return best_result.url;
		} catch (error) {
			handle_provider_error(
				error,
				this.name,
				'search for API documentation',
			);
		}
	}

	private async crawl_documentation(
		url: string,
		depth: 'basic' | 'advanced',
		max_pages?: number,
	) {
		if (!this.firecrawl_provider) {
			throw new ProviderError(
				ErrorType.PROVIDER_ERROR,
				'Firecrawl provider is not available',
				this.name,
			);
		}

		try {
			// Use Firecrawl's crawl mode to get comprehensive documentation
			return await this.firecrawl_provider.process_content(
				url,
				depth,
				'crawl',
			);
		} catch (error) {
			handle_provider_error(
				error,
				this.name,
				'crawl API documentation',
			);
		}
	}

	private parse_content(crawled_content: any): ParsedContent[] {
		if (!crawled_content.raw_contents) {
			return [];
		}

		return crawled_content.raw_contents.map(
			(item: { url: string; content: string }) => {
				const content = item.content.toLowerCase();
				const original_content = item.content;

				// Identify sections by keywords and patterns
				const sections: ParsedContent['sections'] = {};

				// Overview/Introduction
				if (
					this.contains_keywords(content, [
						'overview',
						'introduction',
						'getting started',
						'about',
						'what is',
					])
				) {
					sections.overview =
						this.extract_section(original_content, [
							'overview',
							'introduction',
							'getting started',
						]);
				}

				// Authentication
				if (
					this.contains_keywords(content, [
						'authentication',
						'authorization',
						'auth',
						'api key',
						'bearer',
						'oauth',
						'token',
					])
				) {
					sections.auth = this.extract_section(original_content, [
						'authentication',
						'authorization',
						'auth',
					]);
				}

				// Endpoints/API Reference
				if (
					this.contains_keywords(content, [
						'endpoint',
						'api reference',
						'methods',
						'get ',
						'post ',
						'put ',
						'delete ',
						'patch ',
					])
				) {
					sections.endpoints = this.extract_section(
						original_content,
						['endpoint', 'api reference', 'methods', 'reference'],
					);
				}

				// Error Handling
				if (
					this.contains_keywords(content, [
						'error',
						'status code',
						'http code',
						'exception',
					])
				) {
					sections.errors = this.extract_section(original_content, [
						'error',
						'status code',
					]);
				}

				// Webhooks
				if (
					this.contains_keywords(content, [
						'webhook',
						'event',
						'callback',
						'notification',
					])
				) {
					sections.webhooks = this.extract_section(
						original_content,
						['webhook', 'event'],
					);
				}

				// Pagination
				if (
					this.contains_keywords(content, [
						'pagination',
						'paging',
						'cursor',
						'offset',
						'limit',
						'next page',
					])
				) {
					sections.pagination = this.extract_section(
						original_content,
						['pagination', 'paging'],
					);
				}

				// Versioning
				if (
					this.contains_keywords(content, [
						'version',
						'versioning',
						'deprecat',
						'changelog',
					])
				) {
					sections.versioning = this.extract_section(
						original_content,
						['version', 'changelog'],
					);
				}

				// Rate Limits
				if (
					this.contains_keywords(content, [
						'rate limit',
						'throttle',
						'quota',
						'usage limit',
					])
				) {
					sections.rate_limits = this.extract_section(
						original_content,
						['rate limit', 'throttle', 'quota'],
					);
				}

				// Examples
				if (
					this.contains_keywords(content, [
						'example',
						'sample',
						'curl',
						'request',
						'response',
					])
				) {
					sections.examples = this.extract_section(
						original_content,
						['example', 'sample'],
					);
				}

				return {
					url: item.url,
					content: original_content,
					sections,
				};
			},
		);
	}

	private contains_keywords(
		content: string,
		keywords: string[],
	): boolean {
		return keywords.some((keyword) => content.includes(keyword));
	}

	private extract_section(
		content: string,
		keywords: string[],
	): string[] {
		const sections: string[] = [];
		const lines = content.split('\n');

		let in_section = false;
		let current_section: string[] = [];

		for (const line of lines) {
			const lower_line = line.toLowerCase();

			// Check if this line is a section header
			if (
				keywords.some((keyword) => lower_line.includes(keyword)) &&
				(line.startsWith('#') || line.match(/^[A-Z][^a-z]*$/))
			) {
				// Save previous section if exists
				if (current_section.length > 0) {
					sections.push(current_section.join('\n'));
				}
				current_section = [line];
				in_section = true;
			} else if (in_section) {
				// Continue collecting lines in current section
				// Stop if we hit another major section
				if (line.startsWith('#') && current_section.length > 10) {
					sections.push(current_section.join('\n'));
					current_section = [];
					in_section = false;
				} else {
					current_section.push(line);
				}
			}
		}

		// Add last section
		if (current_section.length > 0) {
			sections.push(current_section.join('\n'));
		}

		return sections.filter((s) => s.trim().length > 0);
	}

	private extract_structured_context(
		parsed_content: ParsedContent[],
	): Omit<
		ApiDocContextResult,
		'metadata' | 'source_provider'
	> {
		const result: Omit<
			ApiDocContextResult,
			'metadata' | 'source_provider'
		> = {
			source_refs: [],
		};

		// Aggregate all sections
		const all_overview: string[] = [];
		const all_auth: string[] = [];
		const all_endpoints: string[] = [];
		const all_errors: string[] = [];
		const all_webhooks: string[] = [];
		const all_pagination: string[] = [];
		const all_versioning: string[] = [];
		const all_rate_limits: string[] = [];
		const all_examples: string[] = [];

		for (const page of parsed_content) {
			// Track source references
			const sections = Object.keys(page.sections);
			if (sections.length > 0) {
				result.source_refs?.push({
					url: page.url,
					role: sections.join(', '),
				});
			}

			// Aggregate sections
			if (page.sections.overview) {
				all_overview.push(...page.sections.overview);
			}
			if (page.sections.auth) {
				all_auth.push(...page.sections.auth);
			}
			if (page.sections.endpoints) {
				all_endpoints.push(...page.sections.endpoints);
			}
			if (page.sections.errors) {
				all_errors.push(...page.sections.errors);
			}
			if (page.sections.webhooks) {
				all_webhooks.push(...page.sections.webhooks);
			}
			if (page.sections.pagination) {
				all_pagination.push(...page.sections.pagination);
			}
			if (page.sections.versioning) {
				all_versioning.push(...page.sections.versioning);
			}
			if (page.sections.rate_limits) {
				all_rate_limits.push(...page.sections.rate_limits);
			}
			if (page.sections.examples) {
				all_examples.push(...page.sections.examples);
			}
		}

		// Process aggregated sections into structured data
		if (all_overview.length > 0) {
			result.overview = all_overview.join('\n\n');
		}

		if (all_auth.length > 0) {
			result.auth = {
				details: all_auth.join('\n\n'),
				methods: this.extract_auth_methods(
					all_auth.join(' '),
				),
			};
		}

		if (all_endpoints.length > 0) {
			result.endpoints = this.parse_endpoints(all_endpoints);
		}

		if (all_errors.length > 0) {
			result.error_handling = {
				details: all_errors.join('\n\n'),
				common_errors: this.extract_error_codes(
					all_errors.join(' '),
				),
			};
		}

		if (all_webhooks.length > 0) {
			result.webhooks = {
				event_types: this.extract_event_types(
					all_webhooks.join(' '),
				),
				security: all_webhooks.join('\n\n'),
			};
		}

		if (all_pagination.length > 0) {
			result.pagination = {
				details: all_pagination.join('\n\n'),
				type: this.detect_pagination_type(
					all_pagination.join(' '),
				),
			};
		}

		if (all_versioning.length > 0) {
			result.versioning = {
				details: all_versioning.join('\n\n'),
			};
		}

		if (all_rate_limits.length > 0) {
			result.rate_limits = {
				details: all_rate_limits.join('\n\n'),
			};
		}

		// Extract base URLs from content
		result.base_urls = this.extract_base_urls(
			parsed_content.map((p) => p.content).join(' '),
		);

		// Extract usage notes
		result.usage_notes = this.extract_usage_notes(parsed_content);

		return result;
	}

	private extract_auth_methods(content: string): string[] {
		const methods: string[] = [];
		const lower = content.toLowerCase();

		if (lower.includes('api key') || lower.includes('apikey')) {
			methods.push('API Key');
		}
		if (lower.includes('bearer')) {
			methods.push('Bearer Token');
		}
		if (lower.includes('oauth')) {
			methods.push('OAuth');
		}
		if (lower.includes('basic auth')) {
			methods.push('Basic Auth');
		}
		if (lower.includes('jwt')) {
			methods.push('JWT');
		}

		return methods;
	}

	private parse_endpoints(
		endpoint_sections: string[],
	): Record<string, any[]> {
		const endpoints: Record<string, any[]> = {
			general: [],
		};

		const http_methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
		const method_regex = new RegExp(
			`(${http_methods.join('|')})\\s+([/\\w{}:.-]+)`,
			'gi',
		);

		for (const section of endpoint_sections) {
			const matches = Array.from(
				section.matchAll(method_regex),
			);

			for (const match of matches) {
				const [, method, path] = match;
				endpoints.general.push({
					method: method.toUpperCase(),
					path: path,
					purpose: this.extract_endpoint_purpose(
						section,
						match.index || 0,
					),
				});
			}
		}

		return endpoints;
	}

	private extract_endpoint_purpose(
		content: string,
		match_index: number,
	): string {
		// Extract the line and surrounding context
		const lines = content.substring(0, match_index).split('\n');
		const nearby_lines = lines.slice(-3);
		return nearby_lines.join(' ').trim().slice(0, 200);
	}

	private extract_error_codes(
		content: string,
	): Array<{ code: string; message?: string }> {
		const errors: Array<{ code: string; message?: string }> =
			[];
		const error_regex =
			/\b(4\d{2}|5\d{2})\b[:\s-]*([^\n.]{0,100})/g;

		const matches = Array.from(content.matchAll(error_regex));
		for (const match of matches) {
			errors.push({
				code: match[1],
				message: match[2]?.trim() || undefined,
			});
		}

		return errors.slice(0, 20); // Limit to 20 common errors
	}

	private extract_event_types(content: string): string[] {
		const events: string[] = [];
		// Look for common webhook event patterns
		const event_regex =
			/\b(\w+\.\w+(?:\.\w+)?)\b|\b(\w+_\w+(?:_\w+)?)\b/g;
		const matches = Array.from(content.matchAll(event_regex));

		for (const match of matches) {
			const event = match[1] || match[2];
			if (
				event &&
				(event.includes('.') || event.includes('_')) &&
				!events.includes(event)
			) {
				events.push(event);
			}
		}

		return events.slice(0, 30); // Limit to 30 events
	}

	private detect_pagination_type(content: string): string {
		const lower = content.toLowerCase();

		if (lower.includes('cursor')) {
			return 'cursor';
		}
		if (lower.includes('offset') || lower.includes('limit')) {
			return 'offset-limit';
		}
		if (lower.includes('page')) {
			return 'page-based';
		}

		return 'unknown';
	}

	private extract_base_urls(content: string): {
		production?: string;
		sandbox?: string;
		other?: Record<string, string>;
	} {
		const base_urls: {
			production?: string;
			sandbox?: string;
			other?: Record<string, string>;
		} = {};

		// Look for API base URLs
		const url_regex =
			/https?:\/\/(?:api|developer|sandbox|test)[\w.-]+\/[\w/]*/gi;
		const matches = Array.from(content.matchAll(url_regex));

		for (const match of matches) {
			const url = match[0];
			const lower_url = url.toLowerCase();

			if (lower_url.includes('sandbox') || lower_url.includes('test')) {
				if (!base_urls.sandbox) {
					base_urls.sandbox = url;
				}
			} else if (lower_url.includes('api')) {
				if (!base_urls.production) {
					base_urls.production = url;
				}
			}
		}

		return base_urls;
	}

	private extract_usage_notes(
		parsed_content: ParsedContent[],
	): string[] {
		const notes: string[] = [];

		// Look for important patterns
		for (const page of parsed_content) {
			const content = page.content;

			// Look for "note", "important", "warning" sections
			const note_regex =
				/(?:note|important|warning|tip)[:\s-]([^\n]{0,200})/gi;
			const matches = Array.from(content.matchAll(note_regex));

			for (const match of matches) {
				if (match[1]?.trim()) {
					notes.push(match[1].trim());
				}
			}
		}

		return notes.slice(0, 15); // Limit to 15 notes
	}

	private create_error_result(error: unknown): ApiDocContextResult {
		const error_obj = error as Error;

		return {
			overview:
				'Failed to extract API documentation context',
			metadata: {
				extraction_depth: 'basic',
			},
			source_provider: this.name,
			error_handling: {
				common_errors: [
					{
						code: 'EXTRACTION_ERROR',
						message: error_obj.message,
					},
				],
			},
		};
	}
}
