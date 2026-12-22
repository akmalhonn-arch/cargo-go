export type TripStatus = 'requested' | 'matched' | 'en_route_pickup' | 'loading' | 'in_transit' | 'delivered' | 'completed' | 'cancelled';
export type Actor = 'shipper' | 'driver' | 'admin' | 'system';

const T: Record<TripStatus, Partial<Record<TripStatus, Actor[]>>> = {
  requested:       { matched: ['driver', 'system'], cancelled: ['shipper', 'admin', 'system'] },
  matched:         { en_route_pickup: ['driver'], requested: ['driver', 'admin'], cancelled: ['shipper', 'driver', 'admin'] },
  en_route_pickup: { loading: ['driver'], cancelled: ['shipper', 'driver', 'admin'] },
  loading:         { in_transit: ['driver'], cancelled: ['admin'] },
  in_transit:      { delivered: ['driver'], cancelled: ['admin'] },
  delivered:       { completed: ['shipper', 'admin', 'system'] },
  completed: {}, cancelled: {},
};

export class InvalidTransition extends Error {
  constructor(public from: TripStatus, public to: TripStatus, public actor: Actor) {
    super(`${actor} cannot move trip ${from} -> ${to}`);
  }
}
export const canTransition = (from: TripStatus, to: TripStatus, actor: Actor) => !!T[from][to]?.includes(actor);
export function assertTransition(from: TripStatus, to: TripStatus, actor: Actor) {
  if (!canTransition(from, to, actor)) throw new InvalidTransition(from, to, actor);
}
export const ACTIVE: TripStatus[] = ['matched', 'en_route_pickup', 'loading', 'in_transit'];
