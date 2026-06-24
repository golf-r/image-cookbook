# Prompt Generation UX Design

**Goal:** Fuse the single-image prompt/template experience into one prompt-with-image section, and keep single-image generation visibly waiting in place until the generated image appears.

## Root cause

- The single creation page renders both `TemplateLibrary` and `TemplateShowcase`, so users see two prompt-template areas with overlapping content.
- `SinglePromptPanel` treats `/api/generate-single` success as “submitted”, but the backend only starts a background task. The UI returns to idle before generation finishes.
- `App.svelte` switches to the gallery tab for every completed task. That is useful for batch generation, but confusing for single-image generation.
- WebSocket `done` events currently carry only a summary, so the frontend cannot reliably render the just-generated file inline from the completion event.

## Chosen approach

Use one single-mode template surface: `TemplateShowcase`, renamed/copy-adjusted as a prompt + sample-image section. Remove the redundant prompt-only library from the single-mode page.

For single-image generation, keep the user on the create page. After submit, mark the task as running immediately, disable the generate button, and show an inline “生成中” state inside `SinglePromptPanel`. When the task completes, use the completed task result filename to render a generated-image preview directly below the composer and refresh the gallery below it. Batch tasks keep their existing behavior of switching to the gallery tab on completion.

## Data flow

1. `SinglePromptPanel.submit()` calls `/api/generate-single`.
2. On success, it records prompt history, applies a running task snapshot, calls `onStarted(taskId)`, and remains in a generating state.
3. `App.svelte` opens the task WebSocket with a task source: `single` or `batch`.
4. Backend `done` events include `results` as well as `summary`.
5. `task.svelte.ts.applyDone()` stores final results and marks the task completed.
6. `SinglePromptPanel` derives the successful result for its active task and renders `/api/images/<filename>?out_dir=<outputDir>` inline.
7. `App.svelte` refreshes the gallery for all completed tasks, but switches tabs only for batch tasks.

## Error handling

- Missing API key still opens settings.
- Submit/network errors remain in the existing inline classified error block.
- Task-level failures from WebSocket set the panel to error and allow retry.
- A completed task with no successful image surfaces an inline error instead of pretending generation succeeded.

## Testing

- Add component tests for `SinglePromptPanel` proving it stays in a generating state after task submission and renders the generated image after task completion.
- Add store coverage proving `applyDone()` preserves final result rows.
- Run focused Vitest tests, then `npm run check` and the frontend test suite.
