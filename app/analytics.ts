import "./analytics.css";

const id = "G-982PP56BVR";
const key = "wayframes:google-analytics";
export const analyticsEnabled =
  import.meta.env.PROD && location.origin === "https://wayframes.fun";
let allowed = false;
let loaded = false;

function tag(..._args: unknown[]) {
  const w = window as Window & { dataLayer?: IArguments[] };
  (w.dataLayer ??= []).push(arguments);
}

function update(accept: boolean) {
  allowed = accept;
  Reflect.set(window, "ga-disable-" + id, !accept);
  if (!accept) {
    for (const name of ["_ga", "_ga_" + id.slice(2)]) {
      document.cookie = name + "=; Max-Age=0; Path=/; Secure";
    }
    return;
  }
  if (loaded) return;
  loaded = true;
  tag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  tag("js", new Date());
  const path = ["/privacy/", "/terms/"].includes(location.pathname) ? location.pathname : "/";
  tag("config", id, {
    page_location: location.origin + path,
    page_referrer: "",
    cookie_domain: "none",
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement("script");
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.append(script);
}

export function trackRender() {
  if (allowed) tag("event", "video_render_complete", { send_to: id });
}

if (analyticsEnabled) {
  const panel = document.createElement("section");
  panel.id = "analytics-choice";
  panel.setAttribute("aria-label", "Optional analytics");
  panel.innerHTML = `
    <p>Allow Google Analytics cookies to measure visits and video renders? <a href="/privacy/#google-analytics" target="_blank" rel="noopener">Privacy Policy</a></p>
    <button type="button">Decline</button><button type="button">Allow</button>`;
  document.body.prepend(panel);
  let trigger: HTMLElement | null = null;
  function sync(choice: string | null) {
    panel.hidden = choice === "yes" || choice === "no";
    update(choice === "yes");
  }
  function choose(choice: string) {
    try {
      localStorage.setItem(key, choice);
    } catch {
      // Use this tab's choice if persistent storage is blocked.
    }
    sync(choice);
    trigger?.focus();
    trigger = null;
  }
  const [decline, accept] = panel.querySelectorAll("button");
  decline.onclick = () => choose("no");
  accept.onclick = () => choose("yes");
  document.querySelectorAll<HTMLElement>("[data-analytics]").forEach(el => el.hidden = false);
  document.addEventListener("click", event => {
    if (!(event.target instanceof HTMLElement) || !event.target.matches("[data-analytics]")) return;
    trigger = event.target;
    trigger.closest("footer")?.before(panel);
    panel.hidden = false;
    (allowed ? accept : decline).focus();
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) sync(event.newValue);
  });
  try {
    sync(localStorage.getItem(key));
  } catch {
    sync(null);
  }
}
