/**
 * utils/custom-select.js — Accessible, theme-native custom dropdown component.
 *
 * Replaces OS-styled `<select>` popups (which ignore brand accents and render
 * inconsistent native highlights) with a scalable, text-only, grouped listbox
 * styled in Floorplan's ice-white & lilac design system.
 */
import { escapeHtml } from './dom.js';

let globalCloseBound = false;

function closeAllCustomSelects(exceptRoot = null) {
  document.querySelectorAll('.fp-cselect.is-open').forEach((el) => {
    if (el === exceptRoot) return;
    el.classList.remove('is-open', 'is-dropup', 'is-align-right');
    const btn = el.querySelector('.fp-cselect__trigger');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
}

function ensureGlobalDismissListener() {
  if (globalCloseBound || typeof document === 'undefined') return;
  globalCloseBound = true;

  document.addEventListener('pointerdown', (e) => {
    const inside = e.target?.closest?.('.fp-cselect');
    if (!inside) closeAllCustomSelects(null);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const open = document.querySelector('.fp-cselect.is-open');
      if (open) {
        e.stopPropagation();
        closeAllCustomSelects(null);
        open.querySelector('.fp-cselect__trigger')?.focus();
      }
    }
  });
}

function flattenOptions(groups) {
  const flat = [];
  for (const g of groups || []) {
    for (const opt of g.options || []) {
      flat.push(opt);
    }
  }
  return flat;
}

/**
 * Builds and mounts a reusable custom select dropdown inside `mountTarget`
 * (or returns the root element if `mountTarget` is omitted).
 *
 * @param {{
 *   id?: string,
 *   value?: string,
 *   groups: Array<{ label?: string, options: Array<{ value: string, label: string }> }>,
 *   ariaLabel?: string,
 *   onChange?: (value: string) => void
 * }} config
 * @returns {HTMLDivElement}
 */
export function createCustomSelect({ id = '', value = '', groups = [], ariaLabel = '', onChange }) {
  ensureGlobalDismissListener();

  const flat = flattenOptions(groups);
  let currentValue = flat.some((o) => o.value === value) ? value : flat[0]?.value ?? '';
  let highlightedIdx = Math.max(
    0,
    flat.findIndex((o) => o.value === currentValue)
  );

  const root = document.createElement('div');
  root.className = 'fp-cselect';
  if (id) root.id = id;
  root.dataset.value = currentValue;

  const listboxId = id ? `${id}-listbox` : `fp-cselect-list-${Math.random().toString(36).slice(2, 8)}`;

  const currentLabel = flat.find((o) => o.value === currentValue)?.label ?? '';

  const menuSectionsHtml = groups
    .map((group, gIdx) => {
      const heading = group.label
        ? `<div class="fp-cselect__group-label" role="presentation">${escapeHtml(group.label)}</div>`
        : '';
      const divider = gIdx > 0 && !group.label ? '<div class="fp-cselect__divider" role="separator"></div>' : '';
      const optsHtml = (group.options || [])
        .map((opt) => {
          const isSelected = opt.value === currentValue;
          return `
            <button
              type="button"
              role="option"
              class="fp-cselect__option ${isSelected ? 'is-selected' : ''}"
              data-value="${escapeHtml(opt.value)}"
              aria-selected="${isSelected ? 'true' : 'false'}"
            >
              <span class="fp-cselect__option-label">${escapeHtml(opt.label)}</span>
              <svg class="fp-cselect__check" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3.5 8.5 6.5 11.5 12.5 4.5"></polyline>
              </svg>
            </button>
          `;
        })
        .join('');
      return `${divider}${heading}${optsHtml}`;
    })
    .join('');

  root.innerHTML = `
    <button
      type="button"
      class="fp-cselect__trigger"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded="false"
      aria-controls="${escapeHtml(listboxId)}"
      ${ariaLabel ? `aria-label="${escapeHtml(ariaLabel)}"` : ''}
    >
      <span class="fp-cselect__value">${escapeHtml(currentLabel)}</span>
      <svg class="fp-cselect__chevron" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="4 6 8 10 12 6"></polyline>
      </svg>
    </button>
    <div id="${escapeHtml(listboxId)}" class="fp-cselect__menu" role="listbox" tabindex="-1">
      ${menuSectionsHtml}
    </div>
  `;

  const trigger = root.querySelector('.fp-cselect__trigger');
  const valueLabelEl = root.querySelector('.fp-cselect__value');
  const menu = root.querySelector('.fp-cselect__menu');
  const optionButtons = Array.from(root.querySelectorAll('.fp-cselect__option'));

  const syncHighlight = () => {
    optionButtons.forEach((btn, i) => {
      btn.classList.toggle('is-highlighted', i === highlightedIdx);
    });
    optionButtons[highlightedIdx]?.scrollIntoView?.({ block: 'nearest' });
  };

  const applyValue = (nextVal, emitChange = true) => {
    const match = flat.find((o) => o.value === nextVal);
    if (!match) return;
    const changed = currentValue !== match.value;
    currentValue = match.value;
    root.dataset.value = currentValue;
    if (valueLabelEl) valueLabelEl.textContent = match.label;

    optionButtons.forEach((btn, idx) => {
      const selected = btn.dataset.value === currentValue;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) highlightedIdx = idx;
    });

    if (emitChange && changed && typeof onChange === 'function') {
      onChange(currentValue);
    }
  };

  const openMenu = () => {
    closeAllCustomSelects(root);
    root.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');

    // Auto-flip upward or right-align if near container edges so menu never clips
    const triggerRect = trigger.getBoundingClientRect();
    const boundsHost = root.closest('.fp-inspector-scroll, .fp-explorer') || document.documentElement;
    const hostRect = boundsHost.getBoundingClientRect();

    const spaceBelow = hostRect.bottom - triggerRect.bottom;
    const spaceAbove = triggerRect.top - hostRect.top;
    const shouldDropUp = hostRect.height > 0 && spaceBelow < 185 && spaceAbove > spaceBelow;
    root.classList.toggle('is-dropup', shouldDropUp);

    const estimatedMenuWidth = 176;
    const overflowsRight = hostRect.width > 0 && triggerRect.left + estimatedMenuWidth > hostRect.right - 4;
    root.classList.toggle('is-align-right', overflowsRight);

    highlightedIdx = Math.max(
      0,
      optionButtons.findIndex((b) => b.dataset.value === currentValue)
    );
    syncHighlight();
  };

  const closeMenu = (restoreFocus = false) => {
    root.classList.remove('is-open', 'is-dropup', 'is-align-right');
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  };

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (root.classList.contains('is-open')) {
      closeMenu(false);
    } else {
      openMenu();
    }
  });

  trigger.addEventListener('keydown', (e) => {
    const isOpen = root.classList.contains('is-open');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openMenu();
      } else if (optionButtons.length > 0) {
        highlightedIdx = (highlightedIdx + 1) % optionButtons.length;
        syncHighlight();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        openMenu();
      } else if (optionButtons.length > 0) {
        highlightedIdx = (highlightedIdx - 1 + optionButtons.length) % optionButtons.length;
        syncHighlight();
      }
    } else if (e.key === 'Home' && isOpen) {
      e.preventDefault();
      highlightedIdx = 0;
      syncHighlight();
    } else if (e.key === 'End' && isOpen) {
      e.preventDefault();
      highlightedIdx = Math.max(0, optionButtons.length - 1);
      syncHighlight();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        const chosen = optionButtons[highlightedIdx]?.dataset.value;
        if (chosen !== undefined) applyValue(chosen, true);
        closeMenu(true);
      }
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    } else if (e.key === 'Tab' && isOpen) {
      closeMenu(false);
    }
  });

  optionButtons.forEach((btn, idx) => {
    btn.addEventListener('mouseenter', () => {
      highlightedIdx = idx;
      syncHighlight();
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyValue(btn.dataset.value, true);
      closeMenu(true);
    });
  });

  menu.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  Object.defineProperty(root, 'value', {
    get() {
      return currentValue;
    },
    set(nextVal) {
      applyValue(String(nextVal), false);
    },
    configurable: true,
  });

  return root;
}
