"use client";

let promptId = 0;
// Native top-layer dialogs can be opened from actions inside an existing modal.
function promptUser(message: string, confirmation: boolean, accept: string) {
  return new Promise<boolean>(resolve => {
    const dialog = document.createElement("dialog");
    dialog.className = "ui-question";
    const title = document.createElement("h2");
    title.textContent = confirmation ? "Xác nhận thao tác" : "Thông báo";
    dialog.setAttribute("aria-label", title.textContent);
    const description = document.createElement("p");
    description.id = "ui-question-" + ++promptId;
    description.textContent = message;
    dialog.setAttribute("aria-describedby", description.id);
    const actions = document.createElement("div");
    const button = (text: string, value: string, variant: string) => {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "button " + variant;
      node.textContent = text;
      node.onclick = () => dialog.close(value);
      actions.append(node);
    };
    if (confirmation) button("Quay lại", "cancel", "secondary");
    button(accept, "ok", confirmation && /xóa|hủy|loại cầu thủ|đặt lại mật khẩu/i.test(message) ? "danger" : "primary");
    dialog.append(title, description, actions);
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === "ok");
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

export function confirmAction(message: string, accept = "Xác nhận") {
  return promptUser(message, true, accept);
}

export function showNotice(message: string) {
  return promptUser(message, false, "Đã hiểu");
}

export function showToast(message: string) {
  const toast = document.createElement("div");
  toast.setAttribute("role", "status");
  toast.className = "ui-toast";
  toast.setAttribute("popover", "manual");
  document.querySelector(".ui-toast")?.remove();
  document.body.append(toast);
  toast.showPopover?.();
  toast.textContent = message;
  window.setTimeout(() => toast.remove(), 3000);
}
