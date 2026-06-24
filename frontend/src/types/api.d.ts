export interface GenerateRequest {
  prompts_path: string;
  prompts_text?: string;
  out_dir: string;
  endpoint: string;
  model: string;
  api_key: string;
  size: string;
  workers: number;
  start: number;
  limit: string | null;
}

export interface GenerateSingleRequest {
  prompt: string;
  filename?: string | null;
  out_dir: string;
  endpoint: string;
  model: string;
  api_key: string;
  size: string;
}

export interface ResultRow {
  id: string;
  filename: string;
  status: 'success' | 'failed' | 'skipped';
  error?: string;
  attempts?: number;
  source?: 'b64_json' | 'url';
  image_path?: string;
}

export interface GalleryItem {
  url: string;
  name: string;
  width?: number | null;
  height?: number | null;
  size_bytes?: number;
  mtime?: number;
}

export interface PromptTemplate {
  id: string;
  category: string;
  title: string;
  description: string;
  prompt: string;
  /** Optional sample image for the showcase. Backend already passes this through. */
  preview?: TemplatePreview;
}

export interface TemplatePreview {
  /** Static asset URL (relative or absolute). */
  imageUrl: string;
  width: number;
  height: number;
  alt: string;
}
