// Only copy read-only lists (tables, squads or award cards), never forms or the app shell.
export function copyList(source: HTMLElement) {
  const copy = source.cloneNode(true) as HTMLElement;
  copy.removeAttribute("id");
  copy.querySelectorAll("[data-award-private]").forEach(node => node.remove());
  copy.querySelectorAll("[data-award-me]").forEach(node => node.removeAttribute("data-award-me"));
  const controls = source.querySelectorAll<HTMLInputElement | HTMLSelectElement>("select,input");
  copy.querySelectorAll("select,input").forEach((node, i) => {
    const control = controls[i];
    if (control instanceof HTMLSelectElement) {
      if (control.closest(".cup-squad-player")) node.remove();
      else node.replaceWith(control.selectedOptions[0]?.textContent ?? "—");
    } else if (control.type === "checkbox") node.replaceWith(control.checked ? "GK" : "—");
    else node.remove();
  });
  // Keep the portrait, not its interactive preview trigger, in the exported copy.
  copy.querySelectorAll(".member-identity-avatar > button.avatar-preview-trigger:not([hidden])").forEach(button => {
    const image = button.querySelector("img");
    if (image) button.replaceWith(image);
  });
  copy.querySelectorAll("[hidden],.filtered-out,dialog,details,button,.seed-update,.match-team-card-heading-actions,.match-team-member-actions,.team-member-controls,.projected-team").forEach(node => node.remove());
  copy.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
  copy.querySelectorAll("a").forEach(link => link.removeAttribute("href"));
  copy.querySelectorAll(".inactive").forEach(node => node.classList.remove("inactive"));
  copy.querySelectorAll("img").forEach(image => { image.loading = "eager"; });
  return copy;
}

// Split on row boundaries; render just one PNG at a time to limit peak memory.
export function sheetParts(sheet: HTMLElement) {
  const rows = Array.from(sheet.querySelectorAll<HTMLElement>("tbody > tr"));
  const width = sheet.scrollWidth;
  const limit = Math.min(8000, Math.floor(10_000_000 / width));
  if (!rows.length || sheet.scrollHeight <= limit) return [[0, rows.length]];
  const room = limit - (sheet.scrollHeight - rows.reduce((sum, row) => sum + row.offsetHeight, 0)) - 64;
  const parts: number[][] = [];
  let start = 0, height = 0;
  rows.forEach((row, i) => {
    if (height && height + row.offsetHeight > room) {
      parts.push([start, i]);
      start = i; height = 0;
    }
    height += row.offsetHeight;
  });
  parts.push([start, rows.length]);
  return parts;
}
