// The status icons' paths, drawn into one <svg> with v-html so a message or toast mounts no icon component.
export const STATUS_ICONS: Partial<Record<string, string>> = {
  success:
    '<path d="M3 8.5l3 3 7-7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  error:
    '<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  warning:
    '<path d="M8 6v3.5M8 12h.01M7.16 2.75a1 1 0 011.68 0l5.87 9.4A1 1 0 0113.87 14H2.13a1 1 0 01-.84-1.85l5.87-9.4z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  info: '<path d="M8 7v4.5M8 4.5h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.4"/>',
}
