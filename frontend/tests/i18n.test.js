import { describe, it, expect, beforeEach } from 'vitest';
import { t, setTranslations, resetTranslations } from '../src/i18n.js';

describe('i18n', () => {
  beforeEach(() => resetTranslations());

  it('returns English defaults and interpolates placeholders', () => {
    expect(t('action.edit_map')).toBe('Edit Map');
    expect(t('history.restored', { id: 12 })).toBe('Room restored to revision #12.');
  });

  it('supports runtime translation overrides and falls back cleanly for unknown keys', () => {
    setTranslations({ 'action.save': 'Save Changes' });
    expect(t('action.save')).toBe('Save Changes');
    expect(t('unknown.key')).toBe('unknown.key');
  });
});
