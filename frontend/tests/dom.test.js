import { describe, it, expect } from 'vitest';
import { escapeHtml } from '../src/utils/dom.js';

describe('utils/dom escapeHtml', () => {
  it('escapes HTML special characters to prevent XSS', () => {
    const malicious = '<img src=x onerror="alert(\'xss\')">&<script>evil()</script>';
    const escaped = escapeHtml(malicious);

    expect(escaped).not.toContain('<img');
    expect(escaped).not.toContain('<script');
    expect(escaped).toBe(
      '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;&lt;script&gt;evil()&lt;/script&gt;'
    );
  });

  it('handles null, undefined, and non-string primitives safely', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(0)).toBe('0');
    expect(escapeHtml(42)).toBe('42');
    expect(escapeHtml('WS-DEV-01')).toBe('WS-DEV-01');
  });
});
