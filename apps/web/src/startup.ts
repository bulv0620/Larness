const LOAD_TIMEOUT_MS = 15_000;

try {
  const stored = localStorage.getItem("larness.theme");
  const dark =
    stored === "dark" ||
    (stored === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
} catch {
  document.documentElement.dataset.theme = "light";
}

function showStartupError(): void {
  const status = document.getElementById("startup-status");
  const error = document.getElementById("startup-error");
  if (status) status.hidden = true;
  if (error) error.hidden = false;
}

let settled = false;
const timeout = window.setTimeout(() => {
  if (settled) return;
  settled = true;
  showStartupError();
}, LOAD_TIMEOUT_MS);

void import("./main").then(
  () => {
    settled = true;
    window.clearTimeout(timeout);
  },
  () => {
    settled = true;
    window.clearTimeout(timeout);
    showStartupError();
  },
);
