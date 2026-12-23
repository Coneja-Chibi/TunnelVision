/* @vitest-environment jsdom */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Host context + heavy local deps mocked so we can exercise the retrieval
// prompt in isolation and assert what the sidecar actually gets told.
vi.mock('../../../st-context.js', () => ({ getContext: vi.fn() }));
vi.mock('../../../../script.js', () => ({
    setExtensionPrompt: vi.fn(),
    extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2 },
    extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
}));
vi.mock('../../../world-info.js', () => ({ loadWorldInfo: vi.fn(async () => ({ entries: {} })) }));
vi.mock('../tree-store.js', () => ({
    getTree: vi.fn((name) => TREES[name]),
    findNodeById: vi.fn(() => null),
    getAllEntryUids: vi.fn(() => []),
    getSettings: vi.fn(() => ({ sidecarAutoRetrieval: true, sidecarContextMessages: 10, conditionalTriggersEnabled: false })),
    isNativeInjectionBook: vi.fn(() => false),
}));
vi.mock('../tool-registry.js', () => ({ getReadableBooks: vi.fn(() => Object.keys(TREES)) }));
vi.mock('../conditions.js', () => ({
    hasEvaluableConditions: vi.fn(() => false),
    separateConditions: vi.fn(() => ({ conditions: [], keywords: [] })),
    mapSelectiveLogic: vi.fn(() => 'AND_ANY'),
    describeSelectiveLogic: vi.fn(() => ''),
    rollKeywordProbability: vi.fn(() => true),
    formatCondition: vi.fn(() => ''),
    CONDITION_DESCRIPTIONS: {},
    CONDITION_LABELS: {},
}));
vi.mock('../llm-sidecar.js', () => ({
    isSidecarConfigured: vi.fn(() => true),
    isCircuitOpen: vi.fn(() => false),
    sidecarGenerate: vi.fn(async () => 'NODES: none'),
    getSidecarModelLabel: vi.fn(() => 'test-model'),
    beginRetrievalScope: vi.fn(),
    endRetrievalScope: vi.fn(),
}));
vi.mock('../activity-feed.js', () => ({
    logSidecarRetrieval: vi.fn(),
    logConditionalEvaluations: vi.fn(),
    setSidecarActive: vi.fn(),
}));
vi.mock('../keyword-trigger-state.js', () => ({ getKeywordTriggeredUids: vi.fn(() => new Set()) }));
vi.mock('../agent-utils.js', () => ({
    applyBackgroundPromptAddendum: vi.fn(s => s),
    buildLanguageDirective: vi.fn(() => ''),
}));

const big = (prefix, n) => ({
    root: {
        id: `${prefix}_root`, label: prefix, entryUids: [],
        children: Array.from({ length: n }, (_, i) => ({
            id: `${prefix}_${i}`, label: `${prefix} category ${i}`, children: [], entryUids: [i],
            summary: `A long summary for ${prefix} category ${i} that describes what lives here in some detail.`,
        })),
    },
});
const TREES = vi.hoisted(() => ({}));

const { getContext } = await import('../../../st-context.js');
const { sidecarGenerate } = await import('../llm-sidecar.js');
const { runSidecarRetrieval } = await import('../sidecar-retrieval.js');

describe('sidecar tree overview', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getContext.mockReturnValue({ chat: [{ is_user: true, is_system: false, mes: 'hello' }] });
        for (const k of Object.keys(TREES)) delete TREES[k];
        Object.assign(TREES, { CharBook: big('Char', 60), PersonaBook: big('Persona', 3) });
    });

    it('shows every active lorebook even when the first one is large', async () => {
        await runSidecarRetrieval('normal');
        const prompt = sidecarGenerate.mock.calls.at(-1)[0].prompt;
        expect(prompt).toContain('Lorebook: PersonaBook');
        expect(prompt).toContain('[Persona_2]');
        expect(prompt).not.toContain('tree truncated');
    });
});
