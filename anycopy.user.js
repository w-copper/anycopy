// ==UserScript==
// @name         AnyCopy Edit/Copy Switch
// @namespace    https://local.anycopy/
// @version      1.0.0
// @description  Floating switch for edit mode and unrestricted copy mode.
// @author       Codex
// @homepageURL  https://github.com/w-copper/anycopy
// @supportURL   https://github.com/w-copper/anycopy/issues
// @downloadURL  https://raw.githubusercontent.com/w-copper/anycopy/main/anycopy.user.js
// @updateURL    https://raw.githubusercontent.com/w-copper/anycopy/main/anycopy.user.js
// @match        http://*/*
// @match        https://*/*
// @match        file:///*
// @run-at       document-start
// @grant        GM_addStyle
// ==/UserScript==

(function () {
  'use strict';

  const STATE_KEY = '__anycopy_mode__';
  const STYLE_ID = 'anycopy-force-style';
  const UI_ID = 'anycopy-switch-root';
  const modeLabel = {
    off: 'Off',
    edit: 'Edit',
    copy: 'Copy',
  };

  let currentMode = sessionStorage.getItem(STATE_KEY) || 'off';
  let observer = null;
  let editTimer = null;

  function addStyle(css) {
    if (typeof GM_addStyle === 'function') {
      GM_addStyle(css);
      return;
    }

    const style = document.createElement('style');
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureForceStyle() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      html.anycopy-copy *, html.anycopy-edit * {
        -webkit-user-select: text !important;
        -moz-user-select: text !important;
        -ms-user-select: text !important;
        user-select: text !important;
      }

      html.anycopy-copy,
      html.anycopy-copy body,
      html.anycopy-edit,
      html.anycopy-edit body {
        -webkit-touch-callout: default !important;
      }

      html.anycopy-edit [contenteditable="true"] {
        outline: 1px dashed rgba(29, 117, 237, 0.6) !important;
        outline-offset: 2px !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function clearInlineSelectionLocks(root) {
    if (!root || !root.querySelectorAll) return;

    const nodes = root.querySelectorAll('*');
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;

      const style = node.style;
      if (!style) continue;

      const userSelect = style.userSelect || style.webkitUserSelect || style.MozUserSelect || style.msUserSelect;
      if (userSelect && userSelect.toLowerCase() === 'none') {
        style.setProperty('user-select', 'text', 'important');
        style.setProperty('-webkit-user-select', 'text', 'important');
      }
    }
  }

  function enableControls(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const selectors = [
      'input',
      'textarea',
      'select',
      'button',
      'option',
      'optgroup',
      'fieldset',
      '[contenteditable]',
      '[aria-disabled="true"]',
      '[inert]',
    ].join(',');

    for (const element of scope.querySelectorAll(selectors)) {
      if (!(element instanceof HTMLElement)) continue;

      element.removeAttribute('disabled');
      element.removeAttribute('readonly');
      element.removeAttribute('aria-disabled');
      element.removeAttribute('inert');

      if (element.matches('input, textarea')) {
        element.readOnly = false;
        element.disabled = false;
      }

      if (element.matches('select, button, option, optgroup, fieldset')) {
        element.disabled = false;
      }

      if (!element.matches('input, textarea, select, button, option, optgroup, fieldset')) {
        element.setAttribute('contenteditable', 'true');
      }
    }
  }

  function enablePageEditing() {
    if (!document.body) return;

    document.designMode = 'on';
    document.body.setAttribute('contenteditable', 'true');
    enableControls(document);
    clearInlineSelectionLocks(document);
  }

  function disablePageEditing() {
    document.designMode = 'off';
    if (document.body) {
      document.body.removeAttribute('contenteditable');
    }
  }

  function clearBlockingHandlers() {
    const props = [
      'oncopy',
      'oncut',
      'onpaste',
      'onselectstart',
      'oncontextmenu',
      'ondragstart',
      'onmousedown',
      'onmouseup',
      'onkeydown',
      'onkeyup',
    ];

    for (const target of [window, document, document.body]) {
      if (!target) continue;
      for (const prop of props) {
        try {
          target[prop] = null;
        } catch (_error) {
          // Some host objects expose read-only handler properties.
        }
      }
    }
  }

  function copySelectionFallback() {
    const selection = window.getSelection();
    const text = selection ? selection.toString() : '';
    if (!text) return false;

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'readonly');
    textarea.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
    document.documentElement.appendChild(textarea);
    textarea.select();

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_error) {
      ok = false;
    }

    textarea.remove();
    return ok;
  }

  function installCopyGuards() {
    const events = [
      'copy',
      'cut',
      'select',
      'selectstart',
      'contextmenu',
      'dragstart',
      'mousedown',
      'mouseup',
      'keydown',
      'keyup',
    ];

    for (const type of events) {
      window.addEventListener(
        type,
        (event) => {
          if (currentMode !== 'copy' && currentMode !== 'edit') return;

          const target = event.target;
          if (target instanceof Element && target.closest(`#${UI_ID}`)) return;

          clearBlockingHandlers();

          if (type === 'keydown') {
            const key = String(event.key || '').toLowerCase();
            const isCopy = (event.ctrlKey || event.metaKey) && key === 'c';
            if (isCopy && currentMode === 'copy') {
              setTimeout(copySelectionFallback, 0);
            }
          }

          event.stopPropagation();
        },
        true,
      );
    }
  }

  function ensureObserver() {
    if (observer || !document.documentElement) return;

    observer = new MutationObserver((mutations) => {
      if (currentMode !== 'copy' && currentMode !== 'edit') return;

      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;
          clearInlineSelectionLocks(node);
          if (currentMode === 'edit') enableControls(node);
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  function applyMode(mode) {
    currentMode = mode;
    sessionStorage.setItem(STATE_KEY, mode);

    document.documentElement.classList.toggle('anycopy-copy', mode === 'copy');
    document.documentElement.classList.toggle('anycopy-edit', mode === 'edit');

    ensureForceStyle();
    clearBlockingHandlers();
    clearInlineSelectionLocks(document);

    if (editTimer) {
      clearInterval(editTimer);
      editTimer = null;
    }

    if (mode === 'edit') {
      enablePageEditing();
      editTimer = setInterval(enablePageEditing, 1500);
    } else {
      disablePageEditing();
    }

    if (mode === 'copy') {
      document.designMode = 'off';
    }

    updateUi();
    ensureObserver();
  }

  function updateUi() {
    const root = document.getElementById(UI_ID);
    if (!root) return;

    const button = root.querySelector('.anycopy-toggle');
    const menu = root.querySelector('.anycopy-menu');
    if (button) {
      button.textContent = modeLabel[currentMode] || 'Off';
      button.setAttribute('data-mode', currentMode);
    }

    if (menu) {
      for (const item of menu.querySelectorAll('button[data-mode]')) {
        item.classList.toggle('is-active', item.getAttribute('data-mode') === currentMode);
      }
    }
  }

  function createButton(label, mode) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('data-mode', mode);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      applyMode(mode);
      const menu = button.closest('.anycopy-menu');
      if (menu) menu.classList.remove('is-open');
    });
    return button;
  }

  function installUi() {
    if (!document.body || document.getElementById(UI_ID)) return;

    addStyle(`
      #${UI_ID} {
        position: fixed;
        top: 42%;
        right: 0;
        z-index: 2147483647;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 13px;
        line-height: 1;
      }

      #${UI_ID},
      #${UI_ID} * {
        box-sizing: border-box;
        -webkit-user-select: none !important;
        user-select: none !important;
      }

      #${UI_ID} .anycopy-toggle {
        width: 48px;
        min-height: 42px;
        border: 0;
        border-radius: 8px 0 0 8px;
        background: #1f2937;
        color: #fff;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
        cursor: pointer;
        font-size: 12px;
        font-weight: 700;
      }

      #${UI_ID} .anycopy-toggle[data-mode="edit"] {
        background: #1d4ed8;
      }

      #${UI_ID} .anycopy-toggle[data-mode="copy"] {
        background: #047857;
      }

      #${UI_ID} .anycopy-menu {
        display: none;
        position: absolute;
        right: 54px;
        top: 0;
        width: 112px;
        padding: 6px;
        border: 1px solid rgba(15, 23, 42, 0.16);
        border-radius: 8px;
        background: #fff;
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.2);
      }

      #${UI_ID} .anycopy-menu.is-open {
        display: grid;
        gap: 5px;
      }

      #${UI_ID} .anycopy-menu button {
        width: 100%;
        height: 30px;
        border: 0;
        border-radius: 6px;
        background: #f3f4f6;
        color: #111827;
        cursor: pointer;
        font-size: 12px;
        font-weight: 600;
        text-align: left;
        padding: 0 10px;
      }

      #${UI_ID} .anycopy-menu button:hover,
      #${UI_ID} .anycopy-menu button.is-active {
        background: #111827;
        color: #fff;
      }
    `);

    const root = document.createElement('div');
    root.id = UI_ID;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'anycopy-toggle';
    toggle.title = 'AnyCopy mode';
    toggle.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      menu.classList.toggle('is-open');
    });

    const menu = document.createElement('div');
    menu.className = 'anycopy-menu';
    menu.append(
      createButton('Edit mode', 'edit'),
      createButton('Copy mode', 'copy'),
      createButton('Off', 'off'),
    );

    root.append(toggle, menu);
    document.body.appendChild(root);

    window.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element) || !event.target.closest(`#${UI_ID}`)) {
          menu.classList.remove('is-open');
        }
      },
      true,
    );

    updateUi();
  }

  function init() {
    ensureForceStyle();
    installCopyGuards();
    ensureObserver();

    const mount = () => {
      installUi();
      applyMode(currentMode);
    };

    if (document.body) {
      mount();
    } else {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    }
  }

  init();
})();
