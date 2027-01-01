import { toToolCallPart } from './tool-call-part';

describe('toToolCallPart', () => {
    it('accepts any tool name with an object input when the caller validates on its own (automation agent)', () => {
        expect(toToolCallPart('c1', 'tasks_tasks_list', { search: 'report' })).toEqual({ type: 'tool_call', id: 'c1', name: 'tasks_tasks_list', input: { search: 'report' }, status: 'pending' });
        expect(toToolCallPart('c2', 'tasks_types_list', undefined)).toMatchObject({ input: {}, status: 'pending' });
    });

    it('answers an input that is not an object as an error', () => {
        expect(toToolCallPart('c1', 'tasks_tasks_list', 'broken')).toMatchObject({ status: 'failed', is_error: true });
    });

    it('uses the parser of the caller and returns its reason to the model', () => {
        const parse = (name: string) => (name === 'known' ? { ok: true as const, input: { parsed: true } } : { ok: false as const, error: `Unknown tool ${name}` });
        expect(toToolCallPart('c1', 'known', {}, parse)).toMatchObject({ input: { parsed: true }, status: 'pending' });
        const failed = toToolCallPart('c2', 'other', {}, parse);
        expect(failed.status).toBe('failed');
        expect(JSON.parse(failed.result ?? '')).toMatchObject({ error: 'Unknown tool other' });
    });
});
