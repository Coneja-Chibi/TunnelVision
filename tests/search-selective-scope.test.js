import { describe, expect, it, vi, beforeEach } from 'vitest';

const books = {
    CharBook: { entries: { a: { uid: 0, comment: 'Char fact', content: 'Character entry zero.' } } },
    PersonaBook: { entries: { b: { uid: 0, comment: 'Persona fact', content: 'Persona entry zero.' } } },
};
const trees = {
    CharBook: { root: { id: 'char_root', label: 'Char', children: [{ id: 'char_node', label: 'Char node', children: [], entryUids: [0] }], entryUids: [] } },
    PersonaBook: { root: { id: 'persona_root', label: 'Persona', children: [{ id: 'persona_node', label: 'Persona node', children: [], entryUids: [0] }], entryUids: [] } },
};

vi.mock('../../../../world-info.js', () => ({ loadWorldInfo: async (name) => books[name] }));
vi.mock('../tool-registry.js', () => ({ getReadableBooks: () => Object.keys(books) }));
vi.mock('../keyword-trigger-state.js', () => ({ getKeywordTriggeredUids: () => new Set() }));
vi.mock('../sidecar-retrieval.js', () => ({ getInjectedNodeIds: () => new Set() }));
vi.mock('../tree-store.js', () => {
    const find = (node, id) => {
        if (!node) return null;
        if (node.id === id) return node;
        for (const c of node.children || []) { const f = find(c, id); if (f) return f; }
        return null;
    };
    return {
        getTree: (name) => trees[name],
        findNodeById: find,
        getAllEntryUids: (node) => node?.entryUids || [],
        getSettings: () => ({ searchMode: 'collapsed', selectiveRetrieval: true }),
    };
});

const { getDefinition, resetSearchLoopTracker } = await import('../tools/search.js');

describe('selective retrieval scope', () => {
    beforeEach(() => resetSearchLoopTracker());

    it('returns the uid only from the books of the nodes the model named', async () => {
        const out = await getDefinition().action({ action: 'retrieve', node_ids: ['char_node'], entry_uids: [0] });
        expect(out).toContain('Character entry zero.');
        expect(out).not.toContain('Persona entry zero.');
    });

    it('still searches every book when no node is named', async () => {
        const out = await getDefinition().action({ action: 'retrieve', entry_uids: [0] });
        expect(out).toContain('Character entry zero.');
        expect(out).toContain('Persona entry zero.');
    });
});
