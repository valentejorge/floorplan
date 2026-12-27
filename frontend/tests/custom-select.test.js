import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createCustomSelect } from '../src/utils/custom-select.js';

describe('utils/custom-select', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders grouped options, updates value on click, and invokes onChange', () => {
    const onChange = vi.fn();
    const select = createCustomSelect({
      id: 'test-device-select',
      value: 'desktop_single',
      ariaLabel: 'Device',
      groups: [
        { options: [{ value: 'none', label: 'None' }] },
        {
          label: 'Workstations',
          options: [
            { value: 'desktop_single', label: '1 Monitor' },
            { value: 'desktop_triple', label: '3 Monitors' },
          ],
        },
      ],
      onChange,
    });
    document.body.appendChild(select);

    expect(select.value).toBe('desktop_single');
    expect(select.querySelector('.fp-cselect__value').textContent).toBe('1 Monitor');
    expect(select.querySelector('.fp-cselect__group-label').textContent).toBe('Workstations');

    const trigger = select.querySelector('.fp-cselect__trigger');
    trigger.click();
    expect(select.classList.contains('is-open')).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const tripleOpt = select.querySelector('.fp-cselect__option[data-value="desktop_triple"]');
    tripleOpt.click();

    expect(select.value).toBe('desktop_triple');
    expect(select.querySelector('.fp-cselect__value').textContent).toBe('3 Monitors');
    expect(select.classList.contains('is-open')).toBe(false);
    expect(onChange).toHaveBeenCalledWith('desktop_triple');
  });

  it('supports keyboard navigation with ArrowDown, Enter, and Escape', () => {
    const onChange = vi.fn();
    const select = createCustomSelect({
      id: 'kbd-select',
      value: 'none',
      groups: [
        {
          options: [
            { value: 'none', label: 'None' },
            { value: 'laptop', label: 'Laptop' },
            { value: 'laptop_monitor', label: 'Laptop + Monitor' },
          ],
        },
      ],
      onChange,
    });
    document.body.appendChild(select);

    const trigger = select.querySelector('.fp-cselect__trigger');
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(select.classList.contains('is-open')).toBe(true);

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(select.value).toBe('laptop');
    expect(onChange).toHaveBeenCalledWith('laptop');
    expect(select.classList.contains('is-open')).toBe(false);

    // Open and dismiss with Escape without changing value
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(select.classList.contains('is-open')).toBe(true);
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(select.classList.contains('is-open')).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
