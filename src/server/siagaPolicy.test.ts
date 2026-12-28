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

  describe('getSosWindowStatus (08:00 - 17:00 WIB)', () => {
    it('is closed before 08:00 WIB (07:59 WIB = 00:59 UTC)', () => {
      const res = getSosWindowStatus(new Date('2026-12-17T00:59:00.000Z'));
      assert.equal(res.currentTimeWib, '07:59');
      assert.equal(res.isOpen, false);
    });

    it('is open at 08:00 WIB (01:00 UTC) and 16:59 WIB (09:59 UTC)', () => {
      const start = getSosWindowStatus(new Date('2026-12-17T01:00:00.000Z'));
      assert.equal(start.currentTimeWib, '08:00');
      assert.equal(start.isOpen, true);

      const almostEnd = getSosWindowStatus(new Date('2026-12-17T09:59:00.000Z'));
      assert.equal(almostEnd.currentTimeWib, '16:59');
      assert.equal(almostEnd.isOpen, true);
    });

    it('is closed at 17:00 WIB (10:00 UTC) and night time (21:30 WIB = 14:30 UTC)', () => {
      const end = getSosWindowStatus(new Date('2026-12-17T10:00:00.000Z'));
      assert.equal(end.currentTimeWib, '17:00');
      assert.equal(end.isOpen, false);

      const night = getSosWindowStatus(new Date('2026-12-17T14:30:00.000Z'));
      assert.equal(night.currentTimeWib, '21:30');
      assert.equal(night.isOpen, false);
    });
  });
});
