import { htmlCodeToSvelte, svelteComponentName } from './board-svelte.utils';

describe('htmlCodeToSvelte', () => {
    it('builds a Svelte component with its stylesheet and onMount scripts', () => {
        const files = [
            { path: 'index.html', content: '<style>\n:root { --brand: #f00; }\n.card { color: var(--brand); }\n</style>\n\n<div class="card">Price {total}</div>\n\n<script>console.log(1)</script>\n\n<script>console.log(2)</script>' },
            { path: 'assets/logo.png', content: 'AAAA', encoding: 'base64' as const },
        ];
        const out = htmlCodeToSvelte(files, 'PricingCard');
        expect(out.map((f) => f.path)).toEqual(['PricingCard.svelte', 'PricingCard.css', 'assets/logo.png']);
        const svelte = out[0].content;
        expect(svelte).toContain("import { onMount } from 'svelte';");
        expect(svelte).toContain("import './PricingCard.css';");
        expect(svelte).toContain('console.log(1)');
        expect(svelte).toContain('onMount(() => {\n\t\tconsole.log(1)\n\n\t\tconsole.log(2)\n\t});');
        expect(svelte.match(/<script/g)).toHaveLength(1);
        expect(svelte).toContain('<div class="card">Price &#123;total&#125;</div>');
        expect(svelte).not.toContain('<style');
        expect(out[1].content).toContain(':root { --brand: #f00; }');
    });

    it('keeps braces inside nested raw-text elements and omits an empty script', () => {
        const out = htmlCodeToSvelte([{ path: 'index.html', content: '<svg><style>.a{fill:red}</style></svg>' }], 'Icon');
        expect(out).toHaveLength(1);
        expect(out[0].content).toBe('<svg><style>.a{fill:red}</style></svg>\n');
    });

    it('fails without an HTML page', () => {
        expect(() => htmlCodeToSvelte([], 'X')).toThrow();
    });
});

describe('svelteComponentName', () => {
    it('makes a PascalCase component name', () => {
        expect(svelteComponentName('pricing card / hero')).toBe('PricingCardHero');
        expect(svelteComponentName('1 column')).toBe('Layer1Column');
        expect(svelteComponentName(null)).toBe('Layer');
    });
});
