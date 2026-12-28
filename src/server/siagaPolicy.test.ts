import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getSosWindowStatus, isSiagaBroadcastSpeakerRole } from './siagaPolicy.ts';

describe('siagaPolicy', () => {
  describe('isSiagaBroadcastSpeakerRole', () => {
    it('allows RT management roles (rt_chair, staff, treasurer)', () => {
      assert.equal(isSiagaBroadcastSpeakerRole('rt_chair'), true);
      assert.equal(isSiagaBroadcastSpeakerRole('staff'), true);
      assert.equal(isSiagaBroadcastSpeakerRole('treasurer'), true);
    });

    it('blocks regular resident unless elevated to group_admin/coordinator', () => {
      assert.equal(isSiagaBroadcastSpeakerRole('resident', { groupRole: 'member' }), false);
      assert.equal(isSiagaBroadcastSpeakerRole('resident', { groupRole: 'listener_only' }), false);
      assert.equal(isSiagaBroadcastSpeakerRole('resident', null), false);
      assert.equal(isSiagaBroadcastSpeakerRole('resident', { groupRole: 'group_admin' }), true);
      assert.equal(isSiagaBroadcastSpeakerRole('resident', { groupRole: 'coordinator' }), true);
    });
  });

  describe('getSosWindowStatus', () => {
    it('is open 24/7 by default (including night time 21:30 WIB)', () => {
      const early = getSosWindowStatus(new Date('2026-12-17T00:59:00.000Z'), false);
      assert.equal(early.currentTimeWib, '07:59');
      assert.equal(early.isOpen, true);

      const night = getSosWindowStatus(new Date('2026-12-17T14:30:00.000Z'), false);
      assert.equal(night.currentTimeWib, '21:30');
      assert.equal(night.isOpen, true);
    });

    it('enforces 08:00 - 17:00 WIB when restrictToWorkHours=true', () => {
      const before = getSosWindowStatus(new Date('2026-12-17T00:59:00.000Z'), true);
      assert.equal(before.isOpen, false);

      const start = getSosWindowStatus(new Date('2026-12-17T01:00:00.000Z'), true);
      assert.equal(start.currentTimeWib, '08:00');
      assert.equal(start.isOpen, true);

      const almostEnd = getSosWindowStatus(new Date('2026-12-17T09:59:00.000Z'), true);
      assert.equal(almostEnd.isOpen, true);

      const end = getSosWindowStatus(new Date('2026-12-17T10:00:00.000Z'), true);
      assert.equal(end.isOpen, false);
    });
  });
});
