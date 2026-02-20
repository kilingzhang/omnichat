import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  InteractionRegistry,
  createInteractionRegistry,
  response,
  button,
  selectMenu,
} from './index.js';
import type {
  ButtonInteractionContext,
} from './types.js';

describe('InteractionRegistry', () => {
  let registry: InteractionRegistry;

  beforeEach(() => {
    registry = createInteractionRegistry();
  });

  describe('handler registration', () => {
    it('should register a button handler', () => {
      const handler = vi.fn();
      const id = registry.onButton('click_me', handler);

      expect(id).toBeDefined();
      expect(registry.size).toBe(1);
    });

    it('should register a select menu handler', () => {
      const handler = vi.fn();
      const id = registry.onSelect('choose_option', handler);

      expect(id).toBeDefined();
      expect(registry.size).toBe(1);
    });

    it('should register a modal handler', () => {
      const handler = vi.fn();
      const id = registry.onModal('feedback_form', handler);

      expect(id).toBeDefined();
      expect(registry.size).toBe(1);
    });

    it('should unregister a handler', () => {
      const handler = vi.fn();
      const id = registry.onButton('test', handler);

      expect(registry.unregister(id)).toBe(true);
      expect(registry.size).toBe(0);
    });

    it('should return false for non-existent handler', () => {
      expect(registry.unregister('nonexistent')).toBe(false);
    });

    it('should clear all handlers', () => {
      registry.onButton('btn1', vi.fn());
      registry.onButton('btn2', vi.fn());
      registry.onSelect('sel1', vi.fn());

      registry.clear();
      expect(registry.size).toBe(0);
    });
  });

  describe('interaction processing', () => {
    const createMockButtonContext = (customId: string, platform = 'discord'): ButtonInteractionContext => ({
      platform,
      interactionType: 'button',
      customId,
      from: { id: 'user1', name: 'Test User' },
      chatId: 'chat1',
      messageId: 'msg1',
      timestamp: Date.now(),
      isDeferred: false,
      isReplied: false,
      button: { id: customId, label: 'Test' },
      defer: vi.fn(),
      reply: vi.fn(),
      editReply: vi.fn(),
      deleteReply: vi.fn(),
    });

    it('should process matching button interaction', async () => {
      const handler = vi.fn();
      registry.onButton('click_me', handler);

      const ctx = createMockButtonContext('click_me');
      const processed = await registry.process(ctx);

      expect(processed).toBe(true);
      expect(handler).toHaveBeenCalledWith(ctx);
    });

    it('should not process non-matching interaction', async () => {
      const handler = vi.fn();
      registry.onButton('click_me', handler);

      const ctx = createMockButtonContext('other_button');
      const processed = await registry.process(ctx);

      expect(processed).toBe(false);
      expect(handler).not.toHaveBeenCalled();
    });

    it('should support wildcard matching', async () => {
      const handler = vi.fn();
      registry.onButton('poll_*', handler);

      const ctx = createMockButtonContext('poll_123');
      const processed = await registry.process(ctx);

      expect(processed).toBe(true);
      expect(handler).toHaveBeenCalledWith(ctx);
    });

    it('should support regex matching', async () => {
      const handler = vi.fn();
      registry.onButton(/^poll_\d+$/, handler);

      const ctx = createMockButtonContext('poll_456');
      const processed = await registry.process(ctx);

      expect(processed).toBe(true);
    });

    it('should filter by platform', async () => {
      const handler = vi.fn();
      registry.onButton('test', handler, { platforms: ['telegram'] });

      // Discord context
      const discordCtx = createMockButtonContext('test', 'discord');
      let processed = await registry.process(discordCtx);
      expect(processed).toBe(false);

      // Telegram context
      const telegramCtx = createMockButtonContext('test', 'telegram');
      processed = await registry.process(telegramCtx);
      expect(processed).toBe(true);
    });

    it('should remove one-time handler after execution', async () => {
      const handler = vi.fn();
      registry.onButton('once', handler, { once: true });

      const ctx = createMockButtonContext('once');
      await registry.process(ctx);

      expect(registry.size).toBe(0);
    });
  });

  describe('waitFor', () => {
    it('should resolve when matching interaction arrives', async () => {
      const promise = registry.waitForButton('test_btn');

      const ctx: ButtonInteractionContext = {
        platform: 'discord',
        interactionType: 'button',
        customId: 'test_btn',
        from: { id: 'user1' },
        chatId: 'chat1',
        messageId: 'msg1',
        timestamp: Date.now(),
        isDeferred: false,
        isReplied: false,
        button: { id: 'test_btn', label: 'Test' },
        defer: vi.fn(),
        reply: vi.fn(),
        editReply: vi.fn(),
        deleteReply: vi.fn(),
      };

      await registry.process(ctx);

      const result = await promise;
      expect(result).toBe(ctx);
    });

    it('should timeout if no interaction arrives', async () => {
      await expect(
        registry.waitFor('missing', { timeout: 100 })
      ).rejects.toThrow('Interaction timeout');
    });
  });
});

describe('ResponseBuilder', () => {
  it('should build text response', () => {
    const content = response().text('Hello!').build();
    expect(content.text).toBe('Hello!');
  });

  it('should build button response', () => {
    const btn = button('id1', 'Click').build();
    const content = response().buttons([btn]).build();
    expect(content.buttons).toHaveLength(1);
  });

  it('should build ephemeral response', () => {
    const content = response().text('Secret').ephemeral().build();
    expect(content.ephemeral).toBe(true);
  });

  it('should build embed response', () => {
    const content = response()
      .embed({
        title: 'Test',
        description: 'Description',
      })
      .build();
    expect(content.embed?.title).toBe('Test');
  });

  it('should chain all methods', () => {
    const btn = button('id', 'Label').build();
    const content = response()
      .text('Text')
      .buttons([btn])
      .ephemeral()
      .embed({ title: 'Title' })
      .build();

    expect(content.text).toBe('Text');
    expect(content.buttons).toHaveLength(1);
    expect(content.ephemeral).toBe(true);
    expect(content.embed?.title).toBe('Title');
  });
});

describe('ButtonBuilder', () => {
  it('should build a basic button', () => {
    const btn = button('my_id', 'My Label').build();
    expect(btn.id).toBe('my_id');
    expect(btn.label).toBe('My Label');
  });

  it('should set button styles', () => {
    expect(button('id', 'Label').primary().build().style).toBe('primary');
    expect(button('id', 'Label').secondary().build().style).toBe('secondary');
    expect(button('id', 'Label').success().build().style).toBe('success');
    expect(button('id', 'Label').danger().build().style).toBe('danger');
  });

  it('should create link button', () => {
    const btn = button('id', 'Link').url('https://example.com').build();
    expect(btn.url).toBe('https://example.com');
    expect(btn.style).toBe('link');
  });

  it('should set emoji', () => {
    const btn = button('id', 'Label').emoji('👍').build();
    expect(btn.emoji).toBe('👍');
  });

  it('should set disabled state', () => {
    const btn = button('id', 'Label').disabled().build();
    expect(btn.disabled).toBe(true);
  });

  it('should throw without id', () => {
    expect(() => button().label('Test').build()).toThrow('Button ID is required');
  });

  it('should throw without label or emoji', () => {
    expect(() => button('id').build()).toThrow('Button label or emoji is required');
  });
});

describe('SelectMenuBuilder', () => {
  it('should build a basic select menu', () => {
    const menu = selectMenu('menu_id')
      .placeholder('Choose...')
      .addOption({ value: 'opt1', label: 'Option 1' })
      .build();

    expect(menu.id).toBe('menu_id');
    expect(menu.placeholder).toBe('Choose...');
    expect(menu.options).toHaveLength(1);
  });

  it('should set min/max values', () => {
    const menu = selectMenu('id')
      .minValues(1)
      .maxValues(3)
      .addOption({ value: '1', label: '1' })
      .build();

    expect(menu.minValues).toBe(1);
    expect(menu.maxValues).toBe(3);
  });

  it('should throw without id', () => {
    expect(() => selectMenu().build()).toThrow('Select menu ID is required');
  });

  it('should throw for string type without options', () => {
    expect(() => selectMenu('id').type('string').build()).toThrow(
      'String select menu requires at least one option'
    );
  });
});

describe('INTERACTION_CAPABILITIES', () => {
  it('should have correct Telegram capabilities', () => {
    const caps = InteractionRegistry.getCapabilities('telegram');
    expect(caps.buttons).toBe(true);
    expect(caps.selectMenu).toBe(false);
    expect(caps.modal).toBe(false);
    expect(caps.ephemeral).toBe(false);
  });

  it('should have correct Discord capabilities', () => {
    const caps = InteractionRegistry.getCapabilities('discord');
    expect(caps.buttons).toBe(true);
    expect(caps.selectMenu).toBe(true);
    expect(caps.modal).toBe(true);
    expect(caps.ephemeral).toBe(true);
    expect(caps.interactionTimeout).toBe(3000);
  });
});
