import { describe, it, expect, vi, beforeEach } from 'vitest';

const ctx = vi.hoisted(() => ({ chat: [], chatId: 'chat-1', chatMetadata: {}, saveMetadataDebounced: vi.fn() }));
const generateRaw = vi.hoisted(() => vi.fn());

vi.mock('../../../../script.js', () => ({ generateRaw: (...a) => generateRaw(...a), saveSettingsDebounced: vi.fn() }));
vi.mock('../../../st-context.js', () => ({ getContext: () => ctx }));
vi.mock('../../../world-info.js', () => ({ loadWorldInfo: async () => ({ entries: {} }) }));
vi.mock('../llm-sidecar.js', () => ({ isSidecarConfigured: () => false, sidecarGenerate: vi.fn() }));
vi.mock('../entry-manager.js', () => ({ createEntry: vi.fn(async () => ({})), findEntryByUid: vi.fn() }));
vi.mock('../agent-utils.js', () => ({ applyBackgroundPromptAddendum: (s) => s, trigramSimilarity: () => 0 }));
vi.mock('../tree-store.js', () => ({
    createEmptyTree: vi.fn(), createTreeNode: vi.fn(), addEntryToNode: vi.fn(), removeEntryFromTree: vi.fn(),
    saveTree: vi.fn(), getAllEntryUids: vi.fn(() => []), consolidateSiblingNodes: vi.fn(), isSummaryTitle: () => false,
    // Tiny chunk size: the chunker packs messages 0-1 into chunk one, message 2 into chunk two.
    getSettings: () => ({ llmChunkTokens: 1 }),
}));

const { ingestChatMessages, getIngestProgress } = await import('../tree-builder.js');

const ok = (n) => JSON.stringify([{ title: `Fact ${n}`, content: `Content ${n}`, keys: [] }]);

describe('ingest progress', () => {
    beforeEach(() => {
        generateRaw.mockReset();
        ctx.chatMetadata = {};
        ctx.chat = [0, 1, 2].map(i => ({ is_user: i % 2 === 0, name: i % 2 ? 'Char' : 'User', mes: `message ${i}` }));
    });

    it('records the last message of every finished chunk', async () => {
        generateRaw.mockResolvedValueOnce(ok(0)).mockResolvedValueOnce(ok(2));
        await ingestChatMessages('Book', { from: 0, to: 2 });
        expect(getIngestProgress('Book')?.lastIndex).toBe(2);
    });

    it('stops advancing at a failed chunk so a restart does not skip it', async () => {
        ctx.chat = [0, 1, 2, 3, 4].map(i => ({ is_user: i % 2 === 0, name: i % 2 ? 'Char' : 'User', mes: `message ${i}` }));
        // chunks: [0-1] ok, [2-3] fails, [4] ok. The later success must not jump past the gap.
        generateRaw.mockResolvedValueOnce(ok(0)).mockRejectedValueOnce(new Error('provider down')).mockResolvedValueOnce(ok(4));
        await ingestChatMessages('Book', { from: 0, to: 4 });
        expect(getIngestProgress('Book')?.lastIndex).toBe(1);
    });

    it('keeps progress per lorebook', async () => {
        generateRaw.mockResolvedValue(ok(0));
        await ingestChatMessages('Book', { from: 0, to: 0 });
        expect(getIngestProgress('Other')).toBeNull();
    });
});
