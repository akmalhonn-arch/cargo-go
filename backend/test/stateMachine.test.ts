import test from 'node:test';
import assert from 'node:assert/strict';
import { canTransition } from '../src/trips/stateMachine';

test('happy path is driver-driven, shipper confirms', () => {
  assert.ok(canTransition('requested', 'matched', 'driver'));
  for (const [a, b] of [['matched', 'en_route_pickup'], ['en_route_pickup', 'loading'], ['loading', 'in_transit'], ['in_transit', 'delivered']] as const)
    assert.ok(canTransition(a, b, 'driver'));
  assert.ok(canTransition('delivered', 'completed', 'shipper'));
});
test('shipper cannot advance driver milestones', () => {
  assert.ok(!canTransition('matched', 'en_route_pickup', 'shipper'));
  assert.ok(!canTransition('in_transit', 'delivered', 'shipper'));
});
test('no skipping states and terminals are final', () => {
  assert.ok(!canTransition('requested', 'in_transit', 'driver'));
  assert.ok(!canTransition('completed', 'cancelled', 'admin'));
  assert.ok(!canTransition('cancelled', 'requested', 'admin'));
});
test('cancel is blocked once cargo is loaded (admin only)', () => {
  assert.ok(!canTransition('loading', 'cancelled', 'shipper'));
  assert.ok(canTransition('loading', 'cancelled', 'admin'));
});
