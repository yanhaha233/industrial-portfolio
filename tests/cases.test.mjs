import test from 'node:test';
import assert from 'node:assert/strict';
import { cases, snapshot } from '../cases.js';

const pallet = (state, id) => state.inventory.find(row => row.pallet_id === id);
const bin = (state, code) => state.locations.find(row => row.code === code);
const outbound = state => state.tasks.filter(row => row.order_no === 'CK-0816');

test('出库单下发后才出现任务、车号和库存预留', () => {
  for (const key of Object.keys(cases)) {
    const before = snapshot(key, 0);
    assert.equal(outbound(before).length, 0);
    assert.equal(before.task.vehicle, null);
    assert.equal(pallet(before, 'TP-203').reserved_by, null);
    const after = snapshot(key, 1);
    assert.equal(outbound(after).length, 1);
    assert.equal(outbound(after)[0].vehicle, 'AGV-07');
    assert.equal(pallet(after, 'TP-203').reserved_by, 'CK-0816');
  }
});

test('正常出库和摆正后恢复都只执行一次原任务，到达出库口后释放预留', () => {
  for (const key of ['normal', 'offset']) {
    const last = cases[key].steps.length - 1;
    for (let i = 1; i <= last; i++) {
      const state = snapshot(key, i);
      assert.deepEqual(outbound(state).map(row => row.task_id), ['TS-1038']);
      assert.equal(pallet(state, 'TP-203').reserved_by, i === last ? null : 'CK-0816');
    }
    const end = snapshot(key, last);
    assert.equal(outbound(end)[0].status, '已完成');
    assert.equal(pallet(end, 'TP-203').bin, 'D01');
    assert.equal(bin(end, 'B03').pallet_id, null);
  }
});

test('人工货占位时只转原任务托盘，重入后 B03 仍锁定', () => {
  const closed = snapshot('blocked', 4);
  const manual = snapshot('blocked', 5);
  const restored = snapshot('blocked', 6);
  const original = pallet(snapshot('blocked', 0), 'TP-901');
  for (const state of [closed, manual, restored]) {
    assert.equal(outbound(state)[0].status, '人工结束');
    assert.deepEqual(pallet(state, 'TP-901'), original);
    assert.equal(pallet(state, 'TP-203').reserved_by, null);
  }
  assert.equal(bin(closed, 'B03').pallet_id, 'TP-203');
  assert.equal(pallet(manual, 'TP-203').area, '人工库');
  for (const state of [manual, restored]) {
    assert.equal(bin(state, 'B03').locked, 1);
    assert.equal(bin(state, 'B03').pallet_id, null);
  }
  assert.equal(pallet(restored, 'TP-203').area, 'AGV 库');
  assert.equal(bin(restored, 'A03').pallet_id, 'TP-203');
});
