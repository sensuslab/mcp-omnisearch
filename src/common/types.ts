// Common type definitions for the MCP Omnisearch server

export interface SearchResult {
	title: string;
	url: string;
	snippet: string;
	score?: number;
	source_provider: string;
	metadata?: Record<string, any>;
}

export interface BaseSearchParams {
	query: string;
	limit?: number;
	include_domains?: string[];
	exclude_domains?: string[];
}

export interface ProcessingResult {
	content: string;
	raw_contents?: Array<{
		url: string;
		content: string;
	}>;
	metadata: {
		title?: string;
		author?: string;
		date?: string;
		word_count?: number;
		failed_urls?: string[];
		urls_processed?: number;
		successful_extractions?: number;
		extract_depth?: 'basic' | 'advanced';
	};
	source_provider: string;
}

export interface EnhancementResult {
	original_content: string;
	enhanced_content: string;
	enhancements: {
		type: string;
		description: string;
	}[];
	sources?: Array<{
		title: string;
		url: string;
	}>;
	source_provider: string;
}

export interface ApiEndpoint {
	method: string;
	path: string;
	purpose?: string;
	parameters?: {
		path?: Record<string, any>;
		query?: Record<string, any>;
		body?: Record<string, any>;
	};
	request_schema?: Record<string, any>;
	response_schema?: Record<string, any>;
	examples?: Array<{
		request?: string;
		response?: string;
	}>;
}

export interface ApiDocContextResult {
	overview?: string;
	auth?: {
		methods?: string[];
		details?: string;
	};
	base_urls?: {
		production?: string;
		sandbox?: string;
		other?: Record<string, string>;
	};
	rate_limits?: {
		details?: string;
		quotas?: Record<string, any>;
	};
	endpoints?: Record<string, ApiEndpoint[]>;
	error_handling?: {
		common_errors?: Array<{
			code: string;
			message?: string;
			description?: string;
		}>;
		details?: string;
	};
	webhooks?: {
		event_types?: string[];
		payload_structure?: Record<string, any>;
		security?: string;
	};
	pagination?: {
		type?: string;
		parameters?: Record<string, any>;
		details?: string;
	};
	versioning?: {
		current_version?: string;
		details?: string;
	};
	usage_notes?: string[];
	source_refs?: Array<{
		url: string;
		role: string;
	}>;
	metadata: {
		total_pages_crawled?: number;
		successful_extractions?: number;
		failed_urls?: string[];
		extraction_depth?: 'basic' | 'advanced';
	};
	source_provider: string;
}

// Provider interfaces
export interface SearchProvider {
	search(params: BaseSearchParams): Promise<SearchResult[]>;
	name: string;
	description: string;
}

export interface ProcessingProvider {
	process_content(
		url: string | string[],
		extract_depth?: 'basic' | 'advanced',
	): Promise<ProcessingResult>;
	name: string;
	description: string;
}

export interface EnhancementProvider {
	enhance_content(content: string): Promise<EnhancementResult>;
	name: string;
	description: string;
}

export interface ApiDocContextProvider {
	extract_api_context(
		query?: string,
		base_url?: string,
		depth?: 'basic' | 'advanced',
		max_pages?: number,
	): Promise<ApiDocContextResult>;
	name: string;
	description: string;
}

// Error types
export enum ErrorType {
	API_ERROR = 'API_ERROR',
	RATE_LIMIT = 'RATE_LIMIT',
	INVALID_INPUT = 'INVALID_INPUT',
	PROVIDER_ERROR = 'PROVIDER_ERROR',
}

export class ProviderError extends Error {
	constructor(
		public type: ErrorType,
		message: string,
		public provider: string,
		public details?: any,
	) {
		super(message);
		this.name = 'ProviderError';
	}
}
