import { describe, it, expect } from 'vitest';
import { unifiedCommands, getCommandMap } from './unified-commands.js';

describe('Unified Commands', () => {
  describe('command definitions', () => {
    it('should have all required basic commands', () => {
      const commandNames = unifiedCommands.map(c => c.name);

      expect(commandNames).toContain('start');
      expect(commandNames).toContain('help');
      expect(commandNames).toContain('id');
      expect(commandNames).toContain('info');
    });

    it('should have group management commands', () => {
      const commandNames = unifiedCommands.map(c => c.name);

      expect(commandNames).toContain('welcome');
      expect(commandNames).toContain('rules');
      expect(commandNames).toContain('announce');
      expect(commandNames).toContain('stats');
    });

    it('should have moderation commands', () => {
      const commandNames = unifiedCommands.map(c => c.name);

      expect(commandNames).toContain('warn');
      expect(commandNames).toContain('mute');
      expect(commandNames).toContain('kick');
      expect(commandNames).toContain('ban');
    });

    it('should have feature commands', () => {
      const commandNames = unifiedCommands.map(c => c.name);

      expect(commandNames).toContain('poll');
      expect(commandNames).toContain('note');
      expect(commandNames).toContain('schedule');
    });

    it('should have interactive commands', () => {
      const commandNames = unifiedCommands.map(c => c.name);

      expect(commandNames).toContain('buttons');
      expect(commandNames).toContain('embed');
      expect(commandNames).toContain('caps');
    });
  });

  describe('command properties', () => {
    it('should have valid name for all commands', () => {
      for (const cmd of unifiedCommands) {
        expect(cmd.name).toBeTruthy();
        expect(cmd.name).toMatch(/^[a-z][a-z0-9_]*$/);
      }
    });

    it('should have valid description for all commands', () => {
      for (const cmd of unifiedCommands) {
        expect(cmd.description).toBeTruthy();
        expect(cmd.description.length).toBeLessThanOrEqual(100);
      }
    });

    it('should have handler function for all commands', () => {
      for (const cmd of unifiedCommands) {
        expect(typeof cmd.handler).toBe('function');
      }
    });

    it('should mark admin commands with permissions', () => {
      const adminCommands = ['warn', 'mute', 'kick', 'ban'];

      for (const cmd of unifiedCommands) {
        if (adminCommands.includes(cmd.name)) {
          expect(cmd.permissions).toContain('admin');
        }
      }
    });

    it('should mark platform-specific commands correctly', () => {
      const telegramOnly = unifiedCommands.filter(
        c => c.platforms && c.platforms.includes('telegram')
      );
      const discordOnly = unifiedCommands.filter(
        c => c.platforms && c.platforms.includes('discord')
      );

      // Telegram 专属命令
      expect(telegramOnly.map(c => c.name)).toContain('keyboard');
      expect(telegramOnly.map(c => c.name)).toContain('hide');

      // Discord 专属命令
      expect(discordOnly.map(c => c.name)).toContain('selectmenu');
      expect(discordOnly.map(c => c.name)).toContain('modal');
    });
  });

  describe('getCommandMap', () => {
    it('should return command map with prefix', () => {
      const map = getCommandMap();

      expect(map['/start']).toBeDefined();
      expect(map['/help']).toBeDefined();
      expect(map['/ping']).toBeUndefined(); // 没有 ping 命令
    });

    it('should have description and handler for each command', () => {
      const map = getCommandMap();

      for (const [key, cmd] of Object.entries(map)) {
        expect(key.startsWith('/')).toBe(true);
        expect(cmd.description).toBeTruthy();
        expect(typeof cmd.handler).toBe('function');
      }
    });

    it('should have same number of commands as unifiedCommands', () => {
      const map = getCommandMap();
      expect(Object.keys(map).length).toBe(unifiedCommands.length);
    });
  });

  describe('command options', () => {
    it('should have valid option types', () => {
      for (const cmd of unifiedCommands) {
        if (cmd.options) {
          for (const opt of cmd.options) {
            expect(opt.name).toBeTruthy();
            expect(opt.type).toBeTruthy();
            expect(opt.description).toBeTruthy();
          }
        }
      }
    });
  });
});
