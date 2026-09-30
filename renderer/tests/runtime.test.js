import { describe, expect, it } from "vitest";

import {
  blueEyesPayload,
  customizedEvaPayload,
  evaPayload,
  imageCustomizedEvaPayload,
  installRuntime,
  layoutPayload,
  nextFrame,
} from "./dom-fixtures.js";

describe("bootstrap", () => {
  it("installs one idempotent API", () => {
    const window = installRuntime();
    const first = window.__CODEX_SKIN_LITE__;

    installRuntime(window);

    expect(window.__CODEX_SKIN_LITE__).toBe(first);
    expect(typeof first.apply).toBe("function");
    expect(typeof first.status).toBe("function");
    expect(typeof first.cleanup).toBe("function");
  });

  it("returns a synchronous revision acknowledgment for CDP", () => {
    const window = installRuntime({ fixture: "modernThread" });

    const result = window.__CODEX_SKIN_LITE__.apply(layoutPayload(false, 900, 42));

    expect(result).not.toBeInstanceOf(Promise);
    expect(result.revision).toBe(42);
  });

  it("replaces the previous renderer API version", () => {
    const window = installRuntime({
      preload(currentWindow) {
        currentWindow.__CODEX_SKIN_LITE__ = { apiVersion: 20, cleanup() {} };
      },
    });

    expect(window.__CODEX_SKIN_LITE__.apiVersion).toBe(21);
  });
});

describe("centered conversation", () => {
  it("shares one observer and does not refresh on scroll or caret activity", async () => {
    const window = installRuntime({ fixture: "modernThread" });
    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 920, 1));
    const before = window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses;

    window.document
      .querySelector(".thread-scroll-container")
      .dispatchEvent(new window.Event("scroll"));
    window.document.dispatchEvent(new window.Event("selectionchange"));
    await nextFrame(window);

    expect(window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses).toBe(before);
    expect(window.__testObserverCounts).toEqual({
      mutation: 1,
      resize: 1,
      intervals: 0,
    });
  });

  it("centers content and composer together and restores owned styles", async () => {
    const window = installRuntime({ fixture: "modernThreadWithRightPanel" });
    const content = window.document.querySelector("[data-csl-thread-content]");
    const composer = window.document.querySelector(
      "[data-composer-surface-variant]",
    );

    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));
    expect(content.style.maxWidth).toBe("900px");
    expect(composer.style.maxWidth).toBe("900px");

    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(false, 900, 2));
    expect(content.style.paddingTop).toBe("2px");
    expect(content.style.maxWidth).toBe("");
    expect(content.style.width).toBe("");
    expect(content.style.marginLeft).toBe("");
    expect(content.style.marginRight).toBe("");
    expect(composer.getAttribute("style")).toBe(null);
  });

  it("coalesces many relevant mutations into one layout pass", async () => {
    const window = installRuntime({ fixture: "modernThread" });
    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));
    const root = window.document.querySelector("[data-app-shell-root]");
    const before = window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses;

    for (let index = 0; index < 100; index += 1) {
      const panel = window.document.createElement("aside");
      panel.dataset.contextPanel = String(index);
      root.append(panel);
      panel.remove();
    }
    await nextFrame(window);

    expect(window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses).toBe(
      before + 1,
    );
  });

  it("does not rescan parts for message text updates", async () => {
    const window = installRuntime({ fixture: "modernThread" });
    await window.__CODEX_SKIN_LITE__.apply(evaPayload());
    const before = window.__CODEX_SKIN_LITE__.status().metrics.fullScans;
    const message = window.document.querySelector("article");

    for (let index = 0; index < 100; index += 1) {
      message.append(window.document.createTextNode(String(index)));
    }
    await nextFrame(window);

    expect(window.__CODEX_SKIN_LITE__.status().metrics.fullScans).toBe(before);
  });

  it("ignores class churn on ordinary message content", async () => {
    const window = installRuntime({ fixture: "modernThread" });
    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    const message = window.document.querySelector("article");
    const before = window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses;

    message.classList.add("streaming-caret-active");
    await nextFrame(window);

    expect(window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses).toBe(before);
  });

  it("keeps resize observations when layout node identities are unchanged", async () => {
    const window = installRuntime({ fixture: "modernThread" });
    window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));
    const root = window.document.querySelector("[data-app-shell-root]");
    const before = { ...window.__testObserverActivity };

    const transientPanel = window.document.createElement("aside");
    root.append(transientPanel);
    transientPanel.remove();
    await nextFrame(window);

    expect(window.__testObserverActivity).toEqual(before);
  });
});

describe("cached application pages", () => {
  it("styles the visible main and follows ancestor visibility switches", async () => {
    let oldPage, activePage, oldSlot, activeSlot;
    const window = installRuntime({
      fixture: "modernThread",
      preload(currentWindow) {
        oldPage = currentWindow.document.querySelector("[data-app-shell-root]");
        oldPage.dataset.appShellPageSurface = "true";
        activePage = oldPage.cloneNode(true);
        oldPage.style.setProperty("display", "none", "important");
        const frame = currentWindow.document.createElement("div");
        frame.dataset.appShellFrame = "true";
        oldSlot = currentWindow.document.createElement("div");
        oldSlot.dataset.appShellActivePage = "false";
        activeSlot = currentWindow.document.createElement("div");
        activeSlot.dataset.appShellActivePage = "true";
        oldPage.replaceWith(frame);
        frame.append(oldSlot, activeSlot);
        oldSlot.append(oldPage);
        activeSlot.append(activePage);
      },
    });
    const oldMain = oldPage.querySelector("main");
    const activeMain = activePage.querySelector("main");
    const oldContent = oldPage.querySelector("[data-csl-thread-content]");
    const activeContent = activePage.querySelector("[data-csl-thread-content]");
    const payload = evaPayload();
    payload.conversationCentered = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(activeMain.dataset.dsPart).toBe("main");
    expect(oldMain.hasAttribute("data-ds-part")).toBe(false);
    expect(activeContent.style.maxWidth).toBe("900px");
    expect(oldContent.style.maxWidth).toBe("");

    oldSlot.dataset.appShellActivePage = "true";
    activeSlot.dataset.appShellActivePage = "false";
    activePage.style.setProperty("display", "none", "important");
    oldPage.style.removeProperty("display");
    await nextFrame(window);
    expect(oldMain.dataset.dsPart).toBe("main");
    expect(activeMain.hasAttribute("data-ds-part")).toBe(false);
    expect(oldContent.style.maxWidth).toBe("900px");
    expect(activeContent.style.maxWidth).toBe("");
    const before = window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses;
    await nextFrame(window);
    expect(window.__CODEX_SKIN_LITE__.status().metrics.layoutPasses).toBe(before);
  });
});

describe("new conversation composer", () => {
  it("centers the home composer wrapper without styling the inner surface", async () => {
    const window = installRuntime({ fixture: "modernHomeComposer" });
    const composerRoot = window.document.querySelector("[data-codex-composer-root]");
    const wrapper = composerRoot.closest(
      '[class*="max-w-(--thread-content-max-width)"]',
    );
    const composer = window.document.querySelector(
      "[data-composer-surface-variant]",
    );

    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));

    expect(wrapper.style.maxWidth).toBe("900px");
    expect(composerRoot.style.maxWidth).toBe("");
    expect(composer.style.maxWidth).toBe("");
  });
});

describe("Skin API", () => {
  it("removes only the left chat sidebar background and restores it", () => {
    const window = installRuntime({ fixture: "modernThread" });
    const left = window.document.querySelector(".app-shell-left-panel");
    left.style.backgroundColor = "rgb(250, 247, 240)";
    const navigation = window.document.createElement("div");
    navigation.className = "sidebar-navigation";
    navigation.style.backgroundColor = "rgba(255, 255, 255, 0.65)";
    left.append(navigation);
    const summary = window.document.createElement("div");
    summary.dataset.summaryPanelVariant = "summary";
    summary.style.backgroundColor = "rgb(245, 240, 235)";
    window.document.querySelector("main").append(summary);
    const payload = evaPayload();
    window.__CODEX_SKIN_LITE__.apply(payload);
    const original = window.getComputedStyle(left).backgroundColor;
    const summaryColor = window.getComputedStyle(summary).backgroundColor;
    payload.revision++;
    payload.theme.customization = {background: {useNativeSidebarBackground: false}};
    window.__CODEX_SKIN_LITE__.apply(payload);
    // happy-dom does not apply cascade layers; verify emission here and paint with live CDP.
    const css = () => window.document.querySelector("#codex-skin-lite-theme").textContent;
    expect(css()).toContain('.app-shell-left-panel[data-ds-part="sidebar"]::after');
    expect(css()).toContain('.app-shell-left-panel[data-ds-part="sidebar"] .sidebar-navigation');
    expect(css()).toMatch(/@layer dreamskin-community\s*\{\s*\.app-shell-left-panel/);
    expect(window.document.querySelectorAll('.app-shell-left-panel[data-ds-part="sidebar"]')).toHaveLength(1);
    expect(window.getComputedStyle(summary).backgroundColor).toBe(summaryColor);
    payload.revision++;
    payload.theme.customization.background.useNativeSidebarBackground = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(css()).not.toContain('.app-shell-left-panel[data-ds-part="sidebar"]::after');
    expect(window.getComputedStyle(left).backgroundColor).toBe(original);
    payload.revision++;
    payload.theme.customization.background.useNativeSidebarBackground = false;
    window.__CODEX_SKIN_LITE__.apply(payload);
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(window.getComputedStyle(left).backgroundColor).toBe("rgb(250, 247, 240)");
  });

  it("retains page backgrounds by default and can remove and restore them", () => {
    const window = installRuntime({ fixture: "modernThread" });
    const surface = window.document.querySelector("[data-app-shell-root]");
    surface.dataset.appShellPageSurface = "true";
    surface.style.backgroundColor = "rgba(240, 240, 240, 0.85)";
    const original = window.getComputedStyle(surface).backgroundColor;
    const payload = evaPayload();
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(surface).backgroundColor).toBe(original);
    payload.revision++;
    payload.theme.customization = { background: { useNativePageBackground: false } };
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(surface).backgroundColor).toBe("transparent");
    payload.revision++;
    payload.theme.customization.background.useNativePageBackground = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(surface).backgroundColor).toBe(original);
    payload.revision++;
    payload.theme.customization.background.useNativePageBackground = false;
    window.__CODEX_SKIN_LITE__.apply(payload);
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(window.getComputedStyle(surface).backgroundColor).toBe(original);
  });

  it.each(['visible', 'full-bleed'])("toggles native top fade %s independently and restores it on cleanup", (mode) => {
    const window = installRuntime({fixture:'modernThread'});
    const fade = window.document.createElement('div');
    fade.setAttribute('data-app-shell-main-content-top-fade', mode);
    fade.style.backgroundImage = 'linear-gradient(white, transparent)';
    window.document.querySelector('main').append(fade);
    const original = window.getComputedStyle(fade).backgroundImage;
    const payload = evaPayload();
    payload.theme.customization = {background:{useNativeTopGradient:false, useNativeBottomGradient:true}};
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(fade).backgroundImage).toBe('none');
    expect(window.document.querySelector('header').dataset.dsPart).toBe('header');
    payload.revision++;
    payload.theme.customization.background.useNativeTopGradient = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(fade).backgroundImage).toBe(original);
    payload.revision++;
    payload.theme.customization.background.useNativeTopGradient = false;
    window.__CODEX_SKIN_LITE__.apply(payload);
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(window.getComputedStyle(fade).backgroundImage).toBe(original);
  });
  it.each(["true", "false", null])("protects right tabs across header layout flag %s and panel reopen", async (flag) => {
    const window = installRuntime({ fixture: "modernThread" });
    const header = window.document.querySelector('header');
    if (flag !== null) header.dataset.appShellHeaderEdgeScroll = flag;
    header.getBoundingClientRect = () => ({left:0,right:1200,top:0,bottom:46});
    const tabs = window.document.createElement('div');
    tabs.dataset.appShellTabStripController = "right";
    tabs.getBoundingClientRect = () => ({left:800,right:1200,top:0,bottom:46});
    const shell = window.document.querySelector('[data-app-shell-root]');
    shell.removeAttribute('data-app-shell-root');
    shell.dataset.appShellUnifiedTabStrip = 'false';
    const main = window.document.querySelector('main');
    const clip = window.document.createElement('div');
    main.replaceWith(clip);
    clip.append(main);
    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    expect(header.dataset.dsPart).toBe('header');
    shell.append(tabs);
    await nextFrame(window);
    expect(header.hasAttribute('data-ds-part')).toBe(false);
    tabs.remove();
    await nextFrame(window);
    expect(header.dataset.dsPart).toBe('header');
  });

  it("can reveal the theme behind the native bottom fade without hiding the composer", () => {
    const window = installRuntime({ fixture: "modernScrollingComposerWithModernRightPanel" });
    const payload = evaPayload();
    payload.theme.customization = {background:{useNativeBottomGradient:false}};
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.document.querySelector('#codex-skin-lite-theme').textContent).toContain('bg-gradient-to-t');
    expect(window.document.querySelector('[data-thread-scroll-footer]')).not.toBeNull();
    payload.revision++;
    payload.theme.customization.background.useNativeBottomGradient = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.document.querySelector('#codex-skin-lite-theme').textContent).not.toContain('bg-gradient-to-t');
  });

  it.each([false, true])("toggles the solid footer backdrop with a sibling footer %s", (sibling) => {
    const window = installRuntime({fixture: "modernScrollingComposer"});
    const scroll = window.document.querySelector(".thread-scroll-container");
    const footer = scroll.querySelector("[data-thread-scroll-footer]");
    if (sibling) scroll.after(footer);
    const parent = footer.parentElement;
    const backdrop = window.document.createElement("div");
    backdrop.className = "pointer-events-none absolute bottom-0 bg-surface";
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.style.backgroundColor = "rgb(255, 255, 255)";
    footer.prepend(backdrop);
    const originalStyle = footer.getAttribute("style");
    const payload = evaPayload();
    payload.theme.customization = {background:{useNativeBottomGradient:false}, composer:{bottomInsetPx:12}};
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(backdrop).backgroundColor).toBe("transparent");
    expect(footer.style.bottom).toBe("12px");
    expect(footer.parentElement).toBe(parent);
    expect(footer.querySelector('[data-ds-part="composer"]')).not.toBeNull();
    payload.revision++;
    payload.theme.customization.background.useNativeBottomGradient = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(backdrop).backgroundColor).toBe("rgb(255, 255, 255)");
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(footer.getAttribute("style")).toBe(originalStyle);
  });
  it("uses package artwork focus when no custom position is set", async () => {
    const window = installRuntime({ fixture: "modernThread" });

    await window.__CODEX_SKIN_LITE__.apply(evaPayload());

    expect(window.document.querySelector("#codex-skin-lite-theme").textContent).toContain(
      "background-position: 0 0, 44% 38%",
    );
  });

  it("maps the complete main viewport and both side panels", async () => {
    const window = installRuntime({ fixture: "modernThreadWithRightPanel" });

    await window.__CODEX_SKIN_LITE__.apply(evaPayload());

    expect(window.document.querySelector("main").dataset.dsPart).toBe("main");
    expect(window.document.querySelector("header").dataset.dsPart).toBe("header");
    const scroll = window.document.querySelector(".thread-scroll-container");
    expect(scroll.parentElement.dataset.dsPart).toBe("thread");
    expect(scroll.hasAttribute("data-ds-part")).toBe(false);
    expect(scroll.dataset.dsThreadScroll).toBe("true");
    expect(
      [...window.document.querySelectorAll('[data-ds-part="sidebar"]')],
    ).toHaveLength(2);
  });

  it("marks shell tabs but never browser transport or nested transport panels", () => {
    const window = installRuntime({
      fixture: "modernScrollingComposerWithModernRightPanel",
      preload(currentWindow) {
        for (const node of currentWindow.document.querySelectorAll(
          "[data-browser-sidebar-webview-host-root], [data-browser-sidebar-webview], [data-context-panel]",
        )) {
          node.dataset.dsPart = "sidebar";
        }
      },
    });

    window.__CODEX_SKIN_LITE__.apply(evaPayload());

    expect(window.document.querySelector('[data-app-shell-tabs="true"]').dataset.dsPart).toBe(
      "sidebar",
    );
    for (const selector of [
      "[data-browser-sidebar-webview-host-root]",
      "[data-browser-sidebar-webview]",
      "[data-browser-sidebar-webview] [data-context-panel]",
    ]) {
      expect(window.document.querySelector(selector).hasAttribute("data-ds-part")).toBe(false);
    }
  });

  it("replaces one managed style and revokes the previous blob", async () => {
    const window = installRuntime({ fixture: "modernThread" });

    await window.__CODEX_SKIN_LITE__.apply(evaPayload());
    await window.__CODEX_SKIN_LITE__.apply(blueEyesPayload());

    expect(
      window.document.querySelectorAll("#codex-skin-lite-theme"),
    ).toHaveLength(1);
    expect(window.__testBlobUrls.revoked).toHaveLength(1);
  });

  it("cleanup preserves variables and attributes it does not own", async () => {
    const window = installRuntime({ fixture: "modernThread" });
    const main = window.document.querySelector("main");
    window.document.documentElement.style.setProperty(
      "--ds-theme-user-owned",
      "keep",
    );
    main.setAttribute("data-unrelated", "keep");
    await window.__CODEX_SKIN_LITE__.apply(evaPayload());

    window.__CODEX_SKIN_LITE__.cleanup();

    expect(
      window.document.documentElement.style.getPropertyValue(
        "--ds-theme-user-owned",
      ),
    ).toBe("keep");
    expect(main.getAttribute("data-unrelated")).toBe("keep");
    expect(main.hasAttribute("data-ds-part")).toBe(false);
  });
});

describe("composer regressions", () => {
  it.each(["side-chat", "subagent", "codex-main-thread"])("preserves the %s prompt during bootstrap, updates and disconnect", async (kind) => {
    let side, sideFooter, prompt;
    const window = installRuntime({
      fixture: "modernScrollingComposer",
      preload(w) {
        const mainScroll = w.document.querySelector('.thread-scroll-container');
        mainScroll.dataset.pipAnchorHost = 'codex-main-thread';
        side = mainScroll.cloneNode(true);
        side.dataset.pipAnchorHost = kind;
        sideFooter = side.querySelector('[data-thread-scroll-footer]');
        prompt = w.document.createElement('textarea');
        prompt.value = 'Unsent prompt';
        sideFooter.append(prompt);
        const panel = w.document.createElement('aside');
        panel.dataset.appShellFocusArea = 'right-panel';
        panel.append(side);
        w.document.querySelector('main').prepend(panel);
      },
    });
    expect(prompt.isConnected).toBe(true);
    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    await nextFrame(window);
    expect(sideFooter.parentElement).toBe(side);
    expect(prompt.value).toBe('Unsent prompt');
    expect(sideFooter.style.position).toBe('');
    expect(sideFooter.querySelector('[data-composer-surface-variant]').hasAttribute('data-ds-part')).toBe(false);
    const mainScroll = [...window.document.querySelectorAll('[data-pip-anchor-host="codex-main-thread"]')].find(node => !node.closest('aside'));
    expect(mainScroll.querySelector('[data-thread-scroll-footer]').style.position).toBe('fixed');
    const dynamicSide = side.cloneNode(true);
    side.parentElement.append(dynamicSide);
    await nextFrame(window);
    expect(dynamicSide.querySelector('textarea')).not.toBeNull();
    window.__CODEX_SKIN_LITE__.apply({...evaPayload(2), conversationCentered:true});
    expect(mainScroll.querySelector('[data-pip-obstacle="thread-footer"]').style.maxWidth).toBe('900px');
    expect(sideFooter.querySelector('[data-pip-obstacle="thread-footer"]').style.maxWidth).toBe('');
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(prompt.isConnected).toBe(true);
  });
  it("applies background image source options without changing content opacity", async () => {
    const window = installRuntime({ fixture: "modernThread" });

    await window.__CODEX_SKIN_LITE__.apply(imageCustomizedEvaPayload());

    const css = window.document.querySelector("#codex-skin-lite-theme").textContent;
    expect(css).toContain("background-position: 0 0, calc(44% + 24px) calc(38% - 14px)");
    expect(css).toContain("linear-gradient");
    expect(css).toContain("color-mix");
    expect(css).toContain("28%");
    expect(css).toContain("background-size: 100% 100%, contain");
    expect(css).not.toContain("opacity: 0.72");
    expect(css).not.toContain("html::before");
    expect(css).not.toContain("isolation: isolate");
  });

  it("applies and restores bounded customization values", async () => {
    const window = installRuntime({ fixture: "modernScrollingComposerWithRightPanel" });
    const footer = window.document.querySelector("[data-thread-scroll-footer]");
    const originalParent = footer.parentElement;

    await window.__CODEX_SKIN_LITE__.apply(customizedEvaPayload(1));

    expect(window.document.documentElement.style.getPropertyValue("--ds-theme-color-accent")).toBe("#00aacc");
    expect(window.document.querySelector("#codex-skin-lite-theme").textContent).toContain("background-position: 0 0, 18% 72%");
    expect(footer.parentElement).toBe(originalParent);
    expect(footer.style.bottom).toBe("14px");
    expect(footer.style.left).toBe("22px");
    expect(footer.style.right).toBe("22px");

    await window.__CODEX_SKIN_LITE__.apply(evaPayload(2));
    expect(footer.style.bottom).toBe("0px");
    expect(footer.style.left).toBe("0px");
    expect(footer.style.right).toBe("0px");
  });

  it("fixes a themed footer to the stable thread viewport without moving it", () => {
    const window = installRuntime({ fixture: "modernScrollingComposerWithRightPanel" });
    const scroll = window.document.querySelector(".thread-scroll-container");
    const footer = window.document.querySelector("[data-thread-scroll-footer]");
    const originalStyle = footer.getAttribute("style");
    expect(footer.parentElement).toBe(scroll);

    window.__CODEX_SKIN_LITE__.apply(evaPayload());

    expect(footer.parentElement).toBe(scroll);
    expect(footer.hasAttribute("data-csl-composer-dock")).toBe(false);
    expect(scroll.parentElement.dataset.dsPart).toBe("thread");
    expect(scroll.hasAttribute("data-ds-part")).toBe(false);
    expect(footer.style.position).toBe("fixed");
    expect(footer.style.bottom).toBe("0px");
    expect(footer.style.left).toBe("0px");
    expect(footer.style.right).toBe("0px");

    window.__CODEX_SKIN_LITE__.cleanup();
    expect(footer.parentElement).toBe(scroll);
    expect(footer.hasAttribute("data-csl-composer-dock")).toBe(false);
    expect(footer.getAttribute("style")).toBe(originalStyle);
  });

  it("restores but never deletes the old native footer when a route replaces it", async () => {
    const window = installRuntime({ fixture: "modernScrollingComposer" });
    const scroll = window.document.querySelector(".thread-scroll-container");
    const originalFooter = window.document.querySelector(
      "[data-thread-scroll-footer]",
    );
    const replacementFooter = originalFooter.cloneNode(true);
    const viewport = window.document.querySelector(
      "[data-app-shell-main-content-layout]",
    );

    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    viewport.append(originalFooter);
    scroll.append(replacementFooter);
    await nextFrame(window);

    expect(window.document.querySelectorAll("[data-thread-scroll-footer]")).toHaveLength(2);
    expect(replacementFooter.parentElement).toBe(scroll);
    expect(originalFooter.isConnected).toBe(true);
    expect(originalFooter.style.position).toBe('');
  });

  it("removes a stale footer left by the previous docking runtime", () => {
    let legacyFooter;
    let originalParent;
    const window = installRuntime({
      fixture: "modernScrollingComposer",
      preload(currentWindow) {
        originalParent = currentWindow.document.querySelector(
          ".thread-scroll-container",
        );
        legacyFooter = currentWindow.document
          .querySelector("[data-thread-scroll-footer]")
          .cloneNode(true);
        legacyFooter.dataset.cslComposerDock = "true";
        currentWindow.document
          .querySelector("[data-app-shell-main-content-layout]")
          .append(legacyFooter);
        currentWindow.__CODEX_SKIN_LITE__ = {
          apiVersion: 2,
          cleanup() {
            originalParent.append(legacyFooter);
            delete legacyFooter.dataset.cslComposerDock;
          },
        };
      },
    });

    expect(window.document.querySelectorAll("[data-thread-scroll-footer]")).toHaveLength(1);
    expect(legacyFooter.isConnected).toBe(false);
  });

  it("leaves native footer lifecycle to Codex even within the same scroll surface", () => {
    const window = installRuntime({
      fixture: "modernScrollingComposer",
      preload(currentWindow) {
        const scroll = currentWindow.document.querySelector(
          ".thread-scroll-container",
        );
        const duplicate = scroll
          .querySelector("[data-thread-scroll-footer]")
          .cloneNode(true);
        scroll.append(duplicate);
        currentWindow.__CODEX_SKIN_LITE__ = {
          apiVersion: 2,
          cleanup() {},
        };
      },
    });

    expect(window.document.querySelectorAll("[data-thread-scroll-footer]")).toHaveLength(2);
  });

  it("preserves unmarked native footers outside the active scroll surface", () => {
    let staleFooter;
    const window = installRuntime({
      fixture: "modernScrollingComposer",
      preload(currentWindow) {
        const footer = currentWindow.document.querySelector(
          "[data-thread-scroll-footer]",
        );
        staleFooter = footer.cloneNode(true);
        currentWindow.document
          .querySelector("[data-app-shell-main-content-layout]")
          .append(staleFooter);
        currentWindow.__CODEX_SKIN_LITE__ = {
          apiVersion: 2,
          cleanup() {},
        };
      },
    });

    expect(window.document.querySelectorAll("[data-thread-scroll-footer]")).toHaveLength(2);
    expect(staleFooter.isConnected).toBe(true);
  });

  it("does not let a hidden retained route win footer discovery", () => {
    const window = installRuntime({ fixture: "modernScrollingComposer" });
    const main = window.document.querySelector("main");
    const currentScroll = window.document.querySelector(".thread-scroll-container");
    currentScroll.dataset.pipAnchorHost = "codex-main-thread";
    const hiddenScroll = currentScroll.cloneNode(true);
    const hiddenFooter = hiddenScroll.querySelector("[data-thread-scroll-footer]");
    hiddenScroll.hidden = true;
    main
      .querySelector("[data-app-shell-main-content-layout]")
      .insertBefore(hiddenScroll, currentScroll);

    window.__CODEX_SKIN_LITE__.apply(evaPayload());

    expect(hiddenFooter.isConnected).toBe(true);
    expect(hiddenScroll.isConnected).toBe(true);
    expect(currentScroll.dataset.dsThreadScroll).toBe("true");
    expect(currentScroll.querySelector("[data-thread-scroll-footer]")).not.toBeNull();
  });

  it("applies centered width to the footer wrapper, not the inner composer", () => {
    const window = installRuntime({
      fixture: "modernScrollingComposerWithRightPanel",
    });
    const content = window.document.querySelector("[data-csl-thread-content]");
    const wrapper = window.document.querySelector(
      '[data-pip-obstacle="thread-footer"]',
    );
    const composer = window.document.querySelector(
      "[data-composer-surface-variant]",
    );

    window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));

    expect(content.style.maxWidth).toBe("900px");
    expect(wrapper.style.maxWidth).toBe("900px");
    expect(wrapper.style.marginLeft).toBe("0px");
    expect(wrapper.style.marginRight).toBe("300px");
    expect(composer.style.maxWidth).toBe("");
    expect(composer.style.marginLeft).toBe("");
  });

  it("centers content and footer inside the viewport left by the modern tabs panel", () => {
    const window = installRuntime({
      fixture: "modernScrollingComposerWithModernRightPanel",
    });
    const content = window.document.querySelector("[data-csl-thread-content]");
    const wrapper = window.document.querySelector(
      '[data-pip-obstacle="thread-footer"]',
    );

    window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));

    expect(content.style.marginLeft).toBe("0px");
    expect(content.style.marginRight).toBe("285px");
    expect(wrapper.style.marginLeft).toBe("0px");
    expect(wrapper.style.marginRight).toBe("300px");
  });

  it("ignores full-window browser transport and recovers after its wrapper collapses", async () => {
    const window = installRuntime({
      fixture: "modernScrollingComposerWithModernRightPanel",
    });
    const wrapper = window.document.querySelector("#panel-wrapper");
    const host = window.document.querySelector(
      "[data-browser-sidebar-webview-host-root]",
    );
    const webview = window.document.querySelector("[data-browser-sidebar-webview]");
    const content = window.document.querySelector("[data-csl-thread-content]");
    const composer = window.document.querySelector('[data-pip-obstacle="thread-footer"]');

    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));

    expect(content.getBoundingClientRect().left).toBeGreaterThanOrEqual(240);
    expect(content.getBoundingClientRect().right).toBeLessThanOrEqual(900.5);
    expect(composer.getBoundingClientRect().left).toBeGreaterThanOrEqual(240);
    expect(composer.getBoundingClientRect().right).toBeLessThanOrEqual(900.5);

    host.style.display = "block";
    webview.style.display = "block";
    wrapper.style.display = "none";
    await nextFrame(window);

    expect(content.getBoundingClientRect().width).toBeGreaterThanOrEqual(899);
    expect(content.getBoundingClientRect().right).toBeLessThanOrEqual(1200);
  });

  it("clamps constrained content to both edges of an inset parent", async () => {
    const window = installRuntime({
      fixture: "modernScrollingComposerWithModernRightPanel",
      split: true,
    });
    const content = window.document.querySelector("[data-csl-thread-content]");
    const composer = window.document.querySelector('[data-pip-obstacle="thread-footer"]');

    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));

    expect(content.getBoundingClientRect().left).toBe(255);
    expect(content.getBoundingClientRect().right).toBe(885);
    expect(content.getBoundingClientRect().width).toBe(630);
    expect(composer.getBoundingClientRect().left).toBe(240);
    expect(composer.getBoundingClientRect().right).toBe(900);
    expect(composer.getBoundingClientRect().width).toBe(660);
    expect(content.getBoundingClientRect().left - composer.getBoundingClientRect().left).toBe(15);
  });

  it("makes the native title surface transparent under a themed header", () => {
    const window = installRuntime({ fixture: "modernHeaderTitle" });
    const titleSurface = window.document.querySelector(
      "[data-title-surface-fixture]",
    );

    window.__CODEX_SKIN_LITE__.apply(evaPayload());

    expect(titleSurface.dataset.cslHeaderTitleSurface).toBe("true");
    expect(
      window.document.querySelector("#codex-skin-lite-theme").textContent,
    ).toContain('[data-csl-header-title-surface="true"]');
  });

  it("marks an empty toolbar without creating a divider", async () => {
    const window = installRuntime({ fixture: "composerWithoutAttachments" });

    await window.__CODEX_SKIN_LITE__.apply(evaPayload());

    const toolbar = window.document.querySelector(
      "[data-composer-footer-responsive]",
    );
    expect(toolbar.dataset.dsPart).toBe("composer-toolbar-empty");
    expect(
      window.document.querySelectorAll("[data-csl-divider]"),
    ).toHaveLength(0);
  });

  it("focused scrolling and streaming never clear the theme", async () => {
    const window = installRuntime({ fixture: "longFocusedThread" });
    await window.__CODEX_SKIN_LITE__.apply(evaPayload());
    const message = window.document.querySelector("article");
    const thread = window.document.querySelector(".thread-scroll-container");
    const before = window.__CODEX_SKIN_LITE__.status().metrics.fullScans;

    for (let index = 0; index < 100; index += 1) {
      thread.dispatchEvent(new window.Event("scroll"));
      message.append(window.document.createTextNode("stream"));
    }
    await nextFrame(window);

    expect(window.document.querySelector("#codex-skin-lite-theme")).not.toBeNull();
    expect(window.__testBlobUrls.revoked).toHaveLength(0);
    expect(window.__CODEX_SKIN_LITE__.status().metrics.fullScans).toBe(before);
  });

  it("centers content inside the viewport not covered by the right panel", async () => {
    const window = installRuntime({ fixture: "modernThreadWithRightPanel" });
    const content = window.document.querySelector("[data-csl-thread-content]");
    const composer = window.document.querySelector(
      "[data-composer-surface-variant]",
    );

    await window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 900, 1));

    for (const element of [content, composer]) {
      expect(element.style.marginLeft).toBe("0px");
      expect(element.style.marginRight).toBe("300px");
    }
  });
});

// Minimal structures captured from Codex 26.924.22138 (11645).
describe("September 2026 Codex UI", () => {
  it.each([true, false])("centers the transcript body with navigation marker %s", (navigationMarker) => {
    let content;
    const window = installRuntime({
      fixture: "modernScrollingComposerWithModernRightPanel",
      preload(w) {
        content = w.document.querySelector("[data-csl-thread-content]");
        content.removeAttribute("data-csl-thread-content");
        content.className = "mx-auto w-full max-w-(--thread-body-max-width) px-toolbar";
        if (navigationMarker) content.dataset.threadUserMessageNavigationContent = "true";
      },
    });
    window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 777));
    expect(content.style.maxWidth).toBe("777px");
    expect(content.style.marginRight).toBe("285px");
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(content.style.maxWidth).toBe("");
    expect(content.style.paddingTop).toBe("2px");
  });

  it("marks new search-unit messages once, including messages added after apply", async () => {
    const window = installRuntime({
      fixture: "modernThread",
      preload(w) {
        w.document.querySelector("[data-csl-thread-content]").innerHTML =
          '<div data-content-search-unit-key="turn:message"><article data-message-id="nested"></article></div>';
      },
    });
    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    const content = window.document.querySelector("[data-csl-thread-content]");
    expect(content.firstElementChild.dataset.dsPart).toBe("message");
    expect(content.querySelector("article").hasAttribute("data-ds-part")).toBe(false);
    const message = window.document.createElement("div");
    message.dataset.contentSearchUnitKey = "turn:new-message";
    content.append(message);
    await nextFrame(window);
    expect(message.dataset.dsPart).toBe("message");
    const before = window.__CODEX_SKIN_LITE__.status().metrics.fullScans;
    message.append(window.document.createTextNode("streaming text"));
    await nextFrame(window);
    expect(window.__CODEX_SKIN_LITE__.status().metrics.fullScans).toBe(before);
  });

  it("disables the current bottom gradient without aria-hidden markers", () => {
    const window = installRuntime({ fixture: "modernScrollingComposer" });
    const scroll = window.document.querySelector(".thread-scroll-container");
    const holder = window.document.createElement("div");
    holder.className = "sticky bottom-0";
    holder.innerHTML = '<div class="bg-gradient-to-t from-surface via-surface" style="background: rgb(255, 255, 255)"></div>';
    scroll.prepend(holder);
    const fade = holder.firstElementChild;
    const original = window.getComputedStyle(fade).backgroundColor;
    const payload = evaPayload();
    payload.theme.customization = { background: { useNativeBottomGradient: false } };
    window.__CODEX_SKIN_LITE__.apply(payload);
    expect(window.getComputedStyle(fade).backgroundColor).toBe("transparent");
    expect(scroll.querySelector("[data-thread-scroll-footer]").isConnected).toBe(true);
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(window.getComputedStyle(fade).backgroundColor).toBe(original);
  });

  it("removes native summary header stripes without changing other headers", () => {
    const window = installRuntime({ fixture: "modernThread" });
    const summary = window.document.createElement("div");
    summary.dataset.summaryPanelVariant = "summary";
    summary.innerHTML = '<section><header class="sticky bg-surface-elevated-secondary" style="background-color: rgb(255, 255, 255)">Sources</header></section>';
    window.document.querySelector("main").append(summary);
    const header = summary.querySelector("header");
    const ordinaryHeader = window.document.createElement("header");
    ordinaryHeader.className = "bg-surface-elevated-secondary";
    ordinaryHeader.style.backgroundColor = "rgb(255, 255, 255)";
    window.document.body.append(ordinaryHeader);
    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    expect(window.getComputedStyle(header).backgroundColor).toBe("transparent");
    expect(window.getComputedStyle(ordinaryHeader).backgroundColor).toBe("rgb(255, 255, 255)");
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(window.getComputedStyle(header).backgroundColor).toBe("rgb(255, 255, 255)");
  });

  it("themes summary panels without subtracting their width from the transcript", async () => {
    const window = installRuntime({ fixture: "modernScrollingComposerWithRightPanel" });
    window.document.querySelector("[data-app-shell-right-panel]").remove();
    const payload = evaPayload();
    payload.conversationCentered = true;
    window.__CODEX_SKIN_LITE__.apply(payload);
    const content = window.document.querySelector("[data-csl-thread-content]");
    const before = content.getAttribute("style");
    const summary = window.document.createElement("div");
    summary.dataset.summaryPanelVariant = "summary";
    summary.getBoundingClientRect = () => ({left: 900, right: 1200, top: 0, bottom: 800, width: 300, height: 800});
    window.document.querySelector("main").append(summary);
    await nextFrame(window);
    expect(summary.dataset.dsPart).toBe("sidebar");
    expect(content.getAttribute("style")).toBe(before);
    window.__CODEX_SKIN_LITE__.cleanup();
    expect(summary.hasAttribute("data-ds-part")).toBe(false);
  });
});


describe("current layout replacements", () => {
  it("centers a home composer using the current body width class", () => {
    let wrapper;
    const window = installRuntime({
      fixture: "modernHomeComposer",
      preload(w) {
        wrapper = w.document.querySelector("[data-codex-composer-root]").parentElement;
        wrapper.className = "mx-auto w-full max-w-(--thread-body-max-width)";
      },
    });
    window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 777));
    expect(wrapper.style.maxWidth).toBe("777px");
    expect(wrapper.querySelector("[data-composer-surface-variant]").style.maxWidth).toBe("");
  });

  it("centers an empty transcript replacement before messages arrive", async () => {
    const window = installRuntime({
      fixture: "modernThread",
      preload(w) {
        const content = w.document.querySelector("[data-csl-thread-content]");
        content.removeAttribute("data-csl-thread-content");
        content.dataset.threadUserMessageNavigationContent = "true";
        content.className = "max-w-(--thread-body-max-width)";
        content.replaceChildren();
      },
    });
    window.__CODEX_SKIN_LITE__.apply(layoutPayload(true, 777));
    await nextFrame(window);
    const content = window.document.querySelector("[data-thread-user-message-navigation-content]");
    const replacement = window.document.createElement("div");
    replacement.dataset.threadUserMessageNavigationContent = "true";
    replacement.className = "max-w-(--thread-body-max-width)";
    content.replaceWith(replacement);
    await nextFrame(window);
    expect(replacement.style.maxWidth).toBe("777px");
  });

  it("does not theme messages in a secondary thread nested inside the main scroll", () => {
    let secondary;
    const window = installRuntime({
      fixture: "modernThread",
      preload(w) {
        secondary = w.document.createElement("aside");
        secondary.dataset.appShellFocusArea = "right-panel";
        secondary.innerHTML = '<div class="thread-scroll-container" data-pip-anchor-host="side-chat"><div data-content-search-unit-key="side:message"><article></article></div></div>';
        w.document.querySelector(".thread-scroll-container").append(secondary);
      },
    });
    window.__CODEX_SKIN_LITE__.apply(evaPayload());
    expect(secondary.querySelector('[data-ds-part="message"]')).toBeNull();
    expect(window.document.querySelector("[data-message-id=one]").dataset.dsPart).toBe("message");
  });
});


it("themes a titlebar outside main and protects overlapping right tabs", async () => {
  const window = installRuntime({ fixture: "modernThread" });
  const main = window.document.querySelector("main");
  const header = window.document.querySelector("header");
  main.before(header);
  header.dataset.appShellTitlebar = "true";
  header.getBoundingClientRect = () => ({left:0,right:1200,top:0,bottom:46});
  window.__CODEX_SKIN_LITE__.apply(evaPayload());
  expect(header.dataset.dsPart).toBe("header");
  const tabs = window.document.createElement("div");
  tabs.dataset.appShellTabStripController = "right";
  tabs.getBoundingClientRect = () => ({left:800,right:1200,top:0,bottom:46});
  header.append(tabs);
  await nextFrame(window);
  expect(header.hasAttribute("data-ds-part")).toBe(false);
  tabs.remove();
  await nextFrame(window);
  expect(header.dataset.dsPart).toBe("header");
});
