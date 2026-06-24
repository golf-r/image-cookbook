interface PromptSample {
  id: string;
  filename: string;
  prompt_preview: string;
}

interface PromptsState {
  fileName: string;
  text: string;
  total: number;
  sample: PromptSample[];
  error: string;
}

const empty: PromptsState = {
  fileName: '',
  text: '',
  total: 0,
  sample: [],
  error: '',
};

export const prompts: PromptsState = $state({ ...empty });

export function setPrompts(next: Partial<PromptsState>) {
  Object.assign(prompts, next);
}

export function clearPrompts() {
  Object.assign(prompts, empty);
}
