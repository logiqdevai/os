import { chunkMarkdown, keywordTerms } from './chunking.utils';
import { richTextToMarkdown } from '@/shared/utils/text/markdown-text.utils';

describe('chunkMarkdown', () => {
    it('splits at headings and prefixes every chunk with the title and heading path', () => {
        const chunks = chunkMarkdown('Playbook', 'Intro text.\n\n## Customers\n\nWho we sell to.\n\n### Red flags\n\nNo budget.');
        expect(chunks.map((c) => c.heading_path)).toEqual([null, 'Customers', 'Customers > Red flags']);
        expect(chunks[2].content_text).toBe('Playbook — Customers > Red flags\nNo budget.');
        expect(chunks.map((c) => c.chunk_index)).toEqual([0, 1, 2]);
    });

    it('splits long sections into ~1,200-character chunks and keeps an empty page retrievable by title', () => {
        const long = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
        expect(chunkMarkdown('T', long).length).toBeGreaterThan(1);
        expect(chunkMarkdown('Only title', '')).toEqual([{ chunk_index: 0, heading_path: null, content_text: 'Only title' }]);
    });
});

describe('richTextToMarkdown', () => {
    it('turns HTML headings into markdown headings and drops other tags', () => {
        expect(richTextToMarkdown('<h2>Billing</h2><p>Open <b>Account</b> &amp; save.</p>')).toBe('## Billing\n\nOpen Account & save.');
    });
    it('leaves markdown unchanged', () => {
        expect(richTextToMarkdown('## Title\n\n- a')).toBe('## Title\n\n- a');
    });
});

describe('keywordTerms', () => {
    it('drops stop words and short words', () => {
        expect(keywordTerms('How do I change the billing email?')).toEqual(['change', 'billing', 'email']);
    });
});
