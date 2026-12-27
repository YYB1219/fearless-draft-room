import { describe, expect, it, vi } from 'vitest';
import scoutingRaw from '../../../public/data/scouting.json';
import { briefToText, generateBrief } from '../brief';
import { clearConfig, getConfig, isConfigured, narrate, setConfig, validateBaseUrl } from '../llm';
import { renderSafeMarkdown } from '../markdown';
import { insights } from '../scouting';
import type { ScoutingData } from '../types';

const scoutingJson = scoutingRaw as unknown as ScoutingData;

describe('scouting, brief, LLM security & safe markdown', () => {
  it('generates deterministic scouting insights and pre-match brief for Gen.G Esports', () => {
    const cards = insights(scoutingJson, 'geng', (id) => id, 'zh');
    expect(cards.length).toBeGreaterThan(0);

    const brief = generateBrief(scoutingJson, 'geng', (id) => id, 173, 'zh');
    expect(brief).not.toBeNull();
    expect(brief!.seriesPlan.length).toBe(5);
    expect(brief!.banTargets.length).toBeGreaterThan(0);

    const plain = briefToText(brief, (id) => id, 'zh');
    expect(plain).toContain('Gen.G Esports');
    expect(plain).toContain('G1–G5');
  });

  it('enforces HTTPS URL policy, zero network calls when unconfigured, and session storage default', async () => {
    clearConfig();
    expect(isConfigured()).toBe(false);

    const fetchSpy = vi.fn();
    await expect(narrate('facts', 'en', fetchSpy as unknown as typeof fetch)).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();

    expect(validateBaseUrl('https://api.openai.com/v1')).toBe(true);
    expect(validateBaseUrl('http://localhost:11434/v1')).toBe(true);
    expect(validateBaseUrl('http://127.0.0.1:8000/v1')).toBe(true);
    expect(validateBaseUrl('http://evil.example/v1')).toBe(false);

    expect(() =>
      setConfig({ preset: 'custom', baseUrl: 'http://evil.example/v1', apiKey: 'k', model: 'm' }),
    ).toThrow();

    const saved = setConfig({
      preset: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
    });
    expect(saved.storage).toBe('session');
    expect(getConfig()?.storage).toBe('session');
    clearConfig();
  });

  it('renders headings/bullets/bold safely and neutralizes raw HTML / XSS', () => {
    const md = '### Key Plan\n- Ban **Azir** with `<script>alert(1)</script>`\n- Prep counter';
    const html = renderSafeMarkdown(md);
    expect(html).toContain('<h5>Key Plan</h5>');
    expect(html).toContain('<strong>Azir</strong>');
    expect(html).toContain('<ul><li>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
