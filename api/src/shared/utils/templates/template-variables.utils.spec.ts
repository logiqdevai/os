import { fillTemplateVariables, normalizeTemplateVariables, templateVariablesIn } from './template-variables.utils';

describe('template variables', () => {
    const vars = { 'contact.name': 'Maria P.', 'company.name': 'Bee', 'proposal.title': 'MVP', 'contact.first_name': 'Maria' };

    it('fills plain variables and keeps unknown ones visible', () => {
        expect(fillTemplateVariables('Hi {{ contact.name }} from {{company.name}} {{x.y}}', vars)).toBe('Hi Maria P. from Bee {{x.y}}');
    });

    it('repairs variables the editor auto-linked', () => {
        const body = 'Για: {{[contact.name](http://contact.name)}}, {{[company.name](http://company.name)}}.';
        expect(fillTemplateVariables(body, vars)).toBe('Για: Maria P., Bee.');
    });

    it('repairs HTML links and Markdown escapes', () => {
        expect(normalizeTemplateVariables('{{<a href="http://contact.name">contact.name</a>}} {{contact\\_first\\_name}}')).toBe('{{contact.name}} {{contact_first_name}}');
    });

    it('leaves other braces and links outside variables alone', () => {
        const text = 'See [site](http://a.com) and {{ not a var }}';
        expect(normalizeTemplateVariables(text)).toBe(text);
    });

    it('lists variables', () => {
        expect(templateVariablesIn('{{[contact.name](http://contact.name)}} {{contact.name}} {{company.name}}')).toEqual(['contact.name', 'company.name']);
    });

    it('handles empty input', () => {
        expect(fillTemplateVariables(null, vars)).toBeNull();
        expect(fillTemplateVariables('', vars)).toBe('');
    });
});
