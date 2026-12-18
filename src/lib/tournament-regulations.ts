export const MAX_REGULATIONS_LENGTH = 30_000;

// Keep only the document ID, never an arbitrary iframe URL or sharing parameters.
export function googleDocumentId(input: unknown) {
  if (typeof input !== "string" || input.length > 2048) return null;
  try {
    const url = new URL(input.trim());
    if (url.username || url.password) return null;
    const path = url.origin === "https://docs.google.com" ? "document" :
      url.origin === "https://drive.google.com" ? "file" : null;
    if (!path) return null;
    const match = url.pathname.match(/^\/(document|file)\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,200})(?:\/(?:edit|view|preview))?\/?$/);
    return match?.[1] === path ? match[2] : null;
  } catch {
    return null;
  }
}

export function drivePreviewUrl(id?: string) {
  return id && /^[a-zA-Z0-9_-]{10,200}$/.test(id) ? `https://drive.google.com/file/d/${id}/preview` : "";
}
