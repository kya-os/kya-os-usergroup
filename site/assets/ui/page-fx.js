// Keep browser navigation, anchor links and history native. The motion
// layer animates titles, page entries and a decorative layer on nav labels.
// The inline js-anim gate and failsafe leave the site readable with motion
// reduced or this module unavailable.
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

export function shuffle(array) {
  const s = [...array];
  for (let i = s.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [s[i], s[j]] = [s[j], s[i]];
  }
  return s;
}

// Title - shuffle "decryption" reveal.
export class Title {
  constructor(element, options = {}) {
    this.element = element;
    this.originalText = element.textContent;
    this.letters = [];
    this.options = {
      revealDelay: options.revealDelay ?? 0,
      letterDelay: options.letterDelay ?? 30,
      glitchChars: options.glitchChars || "!@#$%^&*()_+-=[]{}|;:,.<>?/~`",
      glitchIterations: options.glitchIterations ?? 3,
    };
    this.init();
  }
  init() {
    // Assistive tech reads the real text via the label on the nearest
    // heading (a bare span cannot carry an accessible name); the animated
    // letter spans (glitch glyphs included) are decorative and hidden.
    (this.element.closest("h1,h2,h3") || this.element).setAttribute("aria-label", this.originalText);
    this.element.textContent = "";
    this.originalText.split("").forEach((char) => {
      const span = document.createElement("span");
      span.className = "title-letter";
      span.setAttribute("aria-hidden", "true");
      span.dataset.char = char;
      span.textContent = char === " " ? "\u00A0" : char;
      span.style.opacity = "0";
      this.element.appendChild(span);
      this.letters.push(span);
    });
  }
  restore() {
    this.element.style.visibility = "visible";
    this.letters.forEach((span) => {
      span.textContent = span.dataset.char === " " ? "\u00A0" : span.dataset.char;
      span.style.opacity = "1";
      span.classList.remove("glitching");
    });
  }
  async animateIn() {
    this.element.style.visibility = "visible";
    await wait(this.options.revealDelay);
    const order = shuffle([...Array(this.letters.length).keys()]);
    await Promise.all(order.map((letterIndex, orderIndex) => this.revealLetter(this.letters[letterIndex], orderIndex * this.options.letterDelay)));
  }
  async revealLetter(span, delay) {
    await wait(delay);
    const original = span.dataset.char;
    if (original === " ") { span.style.opacity = "1"; return; }
    for (let i = 0; i < this.options.glitchIterations; i++) {
      span.textContent = this.options.glitchChars[Math.floor(Math.random() * this.options.glitchChars.length)];
      span.style.opacity = "1";
      span.classList.add("glitching");
      await wait(50);
    }
    span.textContent = original;
    span.classList.remove("glitching");
    span.classList.add("revealed");
  }
}

// Never replace a link's text. Position the temporary glyphs over the
// original letters so proportional characters cannot move neighboring links.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const forcedColors = matchMedia("(forced-colors: active)");
const symbols = "!<>-_\\/[]{}=+*^?#";

function scrambleOnHover(label) {
  const link = label.parentElement;
  const text = label.firstChild;
  const letters = [...text.data];
  let played = false;
  let timer;
  function restore() {
    clearTimeout(timer);
    label.classList.remove("glitching");
    label.querySelectorAll("[data-glyph]").forEach((slot) => slot.remove());
  }
  // Wait for an actual pointer movement. A new page under a stationary
  // cursor should not start a second animation after a click.
  link.addEventListener("pointermove", (event) => {
    if (played || event.pointerType === "touch" || reducedMotion.matches || forcedColors.matches) return;
    played = true;
    const origin = label.getBoundingClientRect().left;
    const range = document.createRange();
    const slots = letters.map((letter, i) => {
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const slot = document.createElement("span");
      slot.setAttribute("aria-hidden", "true");
      const { left, width } = range.getBoundingClientRect();
      slot.style.left = `${left - origin}px`;
      slot.style.width = `${width}px`;
      // Keep punctuation within the original advance, especially on i and l.
      return { slot, letter, pool: width < 6 ? "![]/" : symbols };
    });
    label.append(...slots.map(({ slot }) => slot));
    label.classList.add("glitching");
    let frame = 0;
    function draw() {
      if (frame === 3 || reducedMotion.matches || forcedColors.matches) return restore();
      // Match kya-os.org's three brief, randomized scrambles.
      for (const { slot, letter, pool } of slots) {
        slot.dataset.glyph = letter !== " " && Math.random() > 0.5
          ? pool[Math.floor(Math.random() * pool.length)] : letter;
      }
      frame++;
      timer = setTimeout(draw, 50);
    }
    draw();
  });
  link.addEventListener("pointerdown", restore);
  link.addEventListener("pointerleave", () => { played = false; restore(); });
  window.addEventListener("pagehide", restore);
}

// ScrollSkew - velocity-based skew on scroll, with the handoff's dead zone
// so light scrolls don't wobble. Skipped on touch devices.
export class ScrollSkew {
  constructor(options = {}) {
    this.options = { elements: options.elements || [], skewAmount: options.skewAmount ?? 0.8, lerpSpeed: options.lerpSpeed ?? 0.15 };
    this.lastScroll = 0;
    this.currentSkew = 0;
    this.targetSkew = 0;
    this.init();
  }
  init() {
    if (this.options.elements.length === 0) return;
    if (navigator.maxTouchPoints > 0) return;
    this.options.elements.forEach((el) => { el.style.willChange = "transform"; });
    window.addEventListener("scroll", this.onScroll.bind(this), { passive: true });
    this.update();
  }
  onScroll() {
    const currentScroll = window.scrollY;
    const delta = currentScroll - this.lastScroll;
    this.lastScroll = currentScroll;
    // 1:1 with kya-os.org's SmoothScroll: plain velocity mapping, no dead
    // zone, same 0.1 factor - the two sites must feel identical under hand.
    this.targetSkew = clamp(delta * 0.1 * this.options.skewAmount, -this.options.skewAmount, this.options.skewAmount);
  }
  update() {
    this.targetSkew *= 0.95;
    this.currentSkew = lerp(this.currentSkew, this.targetSkew, this.options.lerpSpeed);
    if (Math.abs(this.currentSkew) > 0.001) {
      this.options.elements.forEach((el) => { el.style.transform = `skewY(${this.currentSkew}deg)`; });
    }
    this.rafId = requestAnimationFrame(this.update.bind(this));
  }
}

// The handoff's PageInit sequence, on the hub's gating: prepare the hidden
// title, release the paused fadeUp entries, decrypt the title, then wire the
// interactive layers.
export async function initPageFx() {
  if (window.__pageFxInit) return;
  window.__pageFxInit = true;
  document.querySelectorAll(".topnav [data-glitch]").forEach(scrambleOnHover);
  const titleEl = document.querySelector("[data-title-reveal]");
  const title = titleEl ? new Title(titleEl, { revealDelay: 0, letterDelay: 30, glitchIterations: 3 }) : null;
  window.addEventListener("pageshow", (e) => { if (e.persisted && title) title.restore(); });
  // Reference orchestration (kya-os.org PageInit): the hero shows, the title
  // decrypts, and only THEN does the rest of the page stagger in - content is
  // sequenced on the title, not raced against it. The hero's own .fx (any
  // ancestor of the title) releases first so the decrypt is visible.
  await wait(50);
  const fx = [...document.querySelectorAll(".fx")];
  fx.filter((el) => titleEl && el.contains(titleEl)).forEach((el) => { el.style.animationPlayState = "running"; });
  try {
    if (title) await title.animateIn();
  } finally {
    // __pageFxInit is already set, so the 2.5s failsafe cannot recover a
    // decrypt failure - the release below must run no matter what.
    fx.forEach((el) => { el.style.animationPlayState = "running"; });
  }
  const main = document.querySelector("main");
  const still = main?.hasAttribute("data-still") ?? false;
  if (main && !still) {
    // 1:1 with kya-os.org, measured in pixels rather than degrees.
    //
    // The class above is the reference's, line for line, and the reference
    // passes skewAmount 0.8 (PageInit.js). Passing 0.8 here does NOT match
    // it: skewY(a) maps (x,y) to (x, y + x*tan(a)), so the shear you see
    // scales with the element's WIDTH, and the reference skews an 800px
    // .spec-page while this site skews a 1080px main. Measured on both
    // deployed sites: 800px and 1080px border boxes, origin centered. At a
    // flat 0.8deg that is 11.2px of shear there against 15.1px here, which
    // reads as a heavier, more restless page.
    //
    // So the DEGREES are normalized to keep the PIXELS equal, capped at the
    // reference amount so a narrow viewport never shears more than kya-os.org
    // does. Do not "restore" this to a flat 0.8: that reverts the feel, not
    // the parity. Verified by measurement, not by eye.
    const REFERENCE_COLUMN = 800;
    const REFERENCE_SKEW = 0.8;
    const skewAmount = Math.min(REFERENCE_SKEW, REFERENCE_SKEW * (REFERENCE_COLUMN / Math.max(main.clientWidth, 1)));
    new ScrollSkew({ elements: [main], skewAmount });
  }
}

// Native navigation remains usable without the motion module.
const resources = document.querySelector(".resources");
const menu = document.getElementById("nav-toggle");
function dismissNavigation({ target, type }) {
  const followLink = type === "click" && target.closest("a");
  if (followLink || !resources.contains(target)) resources.open = false;
  if (followLink || !target.closest(".topnav")) menu.checked = false;
}
document.addEventListener("focusin", dismissNavigation);
document.addEventListener("click", dismissNavigation);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (resources.open) {
    resources.open = false;
    resources.querySelector("summary").focus();
  } else if (menu.checked) {
    menu.checked = false;
    menu.focus();
  }
});

// Recheck the motion preference in case it changed since the theme script ran.
const animated =
  document.documentElement.classList.contains("js-anim") &&
  !reducedMotion.matches;

if (animated) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initPageFx());
  } else {
    initPageFx();
  }
} else {
  // Handshake even when inert, so the failsafe never strips a class that
  // reduced-motion visitors were never given.
  window.__pageFxInit = true;
}
