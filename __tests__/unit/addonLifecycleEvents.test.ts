import {
  ADDON_SAVE_ENTITIES,
  addonAfterSaveEvent,
  addonBeforeSaveEvent,
  addonSavedEvent,
  buildAddonAfterSavePayload,
  runAddonSaveLifecycle,
} from '@/lib/addons/lifecycleEvents';
import { emitEvent } from '@/lib/addons/eventBus';

jest.mock('@/lib/addons/eventBus', () => ({
  emitEvent: jest.fn(async () => undefined),
}));

const mockedEmit = emitEvent as jest.MockedFunction<typeof emitEvent>;

describe('addon lifecycle events', () => {
  beforeEach(() => {
    mockedEmit.mockClear();
  });

  it('names before/after/saved consistently', () => {
    expect(addonBeforeSaveEvent('task')).toBe('task:beforeSave');
    expect(addonAfterSaveEvent('ticket')).toBe('ticket:afterSave');
    expect(addonSavedEvent('task')).toBe('task:saved');
  });

  it('covers all domain save entities', () => {
    expect(ADDON_SAVE_ENTITIES).toEqual(
      expect.arrayContaining([
        'task',
        'ticket',
        'time-entry',
        'call-record',
        'customer',
        'project',
        'timer',
        'allocation',
        'expense',
        'memo',
        'user',
        'organization',
        'application',
        'product',
      ])
    );
  });

  it('builds success after payload', () => {
    expect(buildAddonAfterSavePayload(true, { taskId: 12, created: true })).toEqual({
      taskId: 12,
      created: true,
      success: true,
      error: null,
    });
  });

  it('builds failure after payload from Error', () => {
    expect(buildAddonAfterSavePayload(false, { taskId: 12 }, new Error('boom'))).toEqual({
      taskId: 12,
      success: false,
      error: 'boom',
    });
  });

  it('runAddonSaveLifecycle emits before, after, and saved on success', async () => {
    const result = await runAddonSaveLifecycle(
      'project',
      { created: true, project: { name: 'P' } },
      async () => ({ id: 9 }),
      (r) => ({ projectId: r.id })
    );
    expect(result).toEqual({ id: 9 });
    expect(mockedEmit.mock.calls.map((c) => c[0])).toEqual([
      'project:beforeSave',
      'project:afterSave',
      'project:saved',
    ]);
    expect(mockedEmit.mock.calls[1][1]).toMatchObject({
      success: true,
      created: true,
      projectId: 9,
    });
  });

  it('runAddonSaveLifecycle emits failed afterSave and rethrows', async () => {
    await expect(
      runAddonSaveLifecycle('expense', { created: false }, async () => {
        throw new Error('nope');
      })
    ).rejects.toThrow('nope');
    expect(mockedEmit.mock.calls.map((c) => c[0])).toEqual([
      'expense:beforeSave',
      'expense:afterSave',
    ]);
    expect(mockedEmit.mock.calls[1][1]).toMatchObject({
      success: false,
      error: 'nope',
    });
  });
});
