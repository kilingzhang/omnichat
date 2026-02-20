import { describe, it, expect, beforeEach } from 'vitest';
import { CommandRegistry } from './registry.js';
import type { UnifiedCommand } from './types.js';
import { CommandValidationError } from './types.js';

describe('CommandRegistry', () => {
  let registry: CommandRegistry;

  const mockHandler = async () => {};

  beforeEach(() => {
    registry = new CommandRegistry();
  });

  describe('register', () => {
    it('should register a valid command', async () => {
      const command: UnifiedCommand = {
        name: 'ping',
        description: 'Check bot latency',
        handler: mockHandler,
      };

      const result = await registry.register(command);
      expect(result.success).toBe(true);
      expect(result.name).toBe('ping');
    });

    it('should reject command with invalid name format', async () => {
      const command: UnifiedCommand = {
        name: 'InvalidName',
        description: 'Test command',
        handler: mockHandler,
      };

      const result = await registry.register(command);
      expect(result.success).toBe(false);
      expect(result.error).toContain('must be lowercase');
    });

    it('should reject command with name starting with number', async () => {
      const command: UnifiedCommand = {
        name: '123command',
        description: 'Test command',
        handler: mockHandler,
      };

      const result = await registry.register(command);
      expect(result.success).toBe(false);
    });

    it('should reject command without description', async () => {
      const command: UnifiedCommand = {
        name: 'test',
        description: '',
        handler: mockHandler,
      };

      const result = await registry.register(command);
      expect(result.success).toBe(false);
      expect(result.error).toContain('description');
    });

    it('should reject duplicate command names', async () => {
      await registry.register({ name: 'test', description: 'Test 1', handler: mockHandler });
      const result = await registry.register({ name: 'test', description: 'Test 2', handler: mockHandler });
      expect(result.success).toBe(false);
      expect(result.error).toContain('already registered');
    });

    it('should register command with aliases', async () => {
      const command: UnifiedCommand = {
        name: 'help',
        description: 'Show help',
        aliases: ['h', '?'],
        handler: mockHandler,
      };

      await registry.register(command);
      expect(registry.get('help')).toBeDefined();
      expect(registry.get('h')).toBeDefined();
      expect(registry.get('?')).toBeDefined();
    });
  });

  describe('registerAll', () => {
    it('should register multiple commands', async () => {
      const commands: UnifiedCommand[] = [
        { name: 'ping', description: 'Ping command', handler: mockHandler },
        { name: 'pong', description: 'Pong command', handler: mockHandler },
      ];

      const results = await registry.registerAll(commands);
      expect(results).toHaveLength(2);
      expect(results.every(r => r.success)).toBe(true);
      expect(registry.size).toBe(2);
    });
  });

  describe('unregister', () => {
    it('should unregister an existing command', async () => {
      await registry.register({ name: 'test', description: 'Test', handler: mockHandler });
      expect(registry.unregister('test')).toBe(true);
      expect(registry.get('test')).toBeUndefined();
    });

    it('should return false for non-existent command', () => {
      expect(registry.unregister('nonexistent')).toBe(false);
    });
  });

  describe('get', () => {
    it('should return command by name', async () => {
      await registry.register({ name: 'test', description: 'Test', handler: mockHandler });
      const command = registry.get('test');
      expect(command?.name).toBe('test');
    });

    it('should return undefined for non-existent command', () => {
      expect(registry.get('nonexistent')).toBeUndefined();
    });

    it('should resolve alias to command', async () => {
      await registry.register({
        name: 'help',
        description: 'Help',
        aliases: ['h'],
        handler: mockHandler
      });
      const command = registry.get('h');
      expect(command?.name).toBe('help');
    });
  });

  describe('getAll', () => {
    it('should return all registered commands', async () => {
      await registry.registerAll([
        { name: 'cmd1', description: 'Command 1', handler: mockHandler },
        { name: 'cmd2', description: 'Command 2', handler: mockHandler },
      ]);
      expect(registry.getAll()).toHaveLength(2);
    });
  });

  describe('getVisible', () => {
    it('should filter out hidden commands', async () => {
      await registry.registerAll([
        { name: 'visible', description: 'Visible', handler: mockHandler },
        { name: 'hidden', description: 'Hidden', handler: mockHandler, hidden: true },
      ]);
      expect(registry.getVisible()).toHaveLength(1);
      expect(registry.getVisible()[0].name).toBe('visible');
    });
  });

  describe('cooldowns', () => {
    it('should track command cooldowns', async () => {
      await registry.register({
        name: 'test',
        description: 'Test',
        handler: mockHandler,
        cooldown: 1000,
      });

      expect(registry.isOnCooldown('test', 'user1')).toBe(false);
      registry.setCooldown('test', 'user1');
      expect(registry.isOnCooldown('test', 'user1')).toBe(true);
    });

    it('should return remaining cooldown time', async () => {
      await registry.register({
        name: 'test',
        description: 'Test',
        handler: mockHandler,
        cooldown: 5000,
      });

      registry.setCooldown('test', 'user1');
      const remaining = registry.getRemainingCooldown('test', 'user1');
      expect(remaining).toBeGreaterThan(0);
      expect(remaining).toBeLessThanOrEqual(5000);
    });
  });

  describe('generateHelpText', () => {
    it('should generate help text for all commands', async () => {
      await registry.registerAll([
        { name: 'ping', description: 'Check latency', handler: mockHandler },
        { name: 'help', description: 'Show help', handler: mockHandler },
      ]);

      const help = registry.generateHelpText();
      expect(help).toContain('ping');
      expect(help).toContain('Check latency');
      expect(help).toContain('help');
    });

    it('should group commands by category', async () => {
      await registry.registerAll([
        { name: 'kick', description: 'Kick user', handler: mockHandler, category: 'Moderation' },
        { name: 'ban', description: 'Ban user', handler: mockHandler, category: 'Moderation' },
        { name: 'ping', description: 'Ping', handler: mockHandler, category: 'Utility' },
      ]);

      const help = registry.generateHelpText();
      expect(help).toContain('Moderation');
      expect(help).toContain('Utility');
    });
  });

  describe('prefix', () => {
    it('should use default prefix /', () => {
      expect(registry.prefix).toBe('/');
    });

    it('should accept custom prefix', () => {
      const customRegistry = new CommandRegistry({ prefix: '!' });
      expect(customRegistry.prefix).toBe('!');
    });
  });
});
