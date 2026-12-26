import { describe, it, expect } from 'vitest';
import { highlightMatch, renderSearchResultsHtml } from '../src/search.js';

describe('search formatting and highlighting', () => {
  it('highlights matching query substring safely without XSS', () => {
    expect(highlightMatch('LAPTOP-CEO-01', 'ceo')).toBe(
      'LAPTOP-<mark class="fp-search-mark">CEO</mark>-01'
    );

    const malicious = highlightMatch('<script>ceo</script>', 'ceo');
    expect(malicious).not.toContain('<script>');
    expect(malicious).toContain('&lt;script&gt;<mark class="fp-search-mark">ceo</mark>&lt;/script&gt;');
  });

  it('groups rooms and assets with clean SVG markup, IP/user metadata, and no ugly placeholders', () => {
    const html = renderSearchResultsHtml(
      [
        {
          type: 'room',
          room_id: 3,
          room_name: 'Executive Boardroom',
          building_name: 'HQ Tower',
          floor_name: 'Floor 3',
        },
        {
          type: 'asset',
          hardware_id: 12,
          hardware_name: 'LAPTOP-CEO-01',
          ip: '10.0.3.15',
          mac: 'AA:BB:CC:11:22:33',
          username: 'ceo.user',
          room_id: 3,
          room_name: 'Executive Boardroom',
          building_name: 'HQ Tower',
          floor_name: 'Floor 3',
        },
        {
          type: 'asset',
          hardware_id: 99,
          hardware_name: 'PC-SPARE-01',
          ip: '',
          room_id: null,
        },
      ],
      'ceo'
    );

    expect(html).toContain('Maps');
    expect(html).toContain('IT Assets');
    expect(html).toContain('10.0.3.15');
    expect(html).toContain('<mark class="fp-search-mark">ceo</mark>.user');
    expect(html).toContain('LAPTOP-<mark class="fp-search-mark">CEO</mark>-01');
    expect(html).toContain('Unmapped');
    // Must not render raw emojis or double dashes
    expect(html).not.toContain('💻');
    expect(html).not.toContain('🗺️');
    expect(html).not.toContain('📍');
    expect(html).not.toContain('— —');
  });

  it('renders a clean empty state when no items match', () => {
    const html = renderSearchResultsHtml([], 'nonexistent');
    expect(html).toContain('No results found');
  });
});
