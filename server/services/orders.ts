import { isValidObjectId } from 'mongoose';
import { Order, Restaurant } from '../models/index.js';
import { DomainError } from './errors.js';

const after = (from: Date, minutes: number) => new Date(from.getTime() + minutes * 60_000);

/** The order simulator: the whole timeline is fixed when the order is placed. */
export function schedule(placedAt: Date, prepMinutes: number, travel: number) {
  const prep = Math.max(prepMinutes, 3);
  return {
    placedAt,
    acceptedAt: after(placedAt, 1),
    preparingAt: after(placedAt, 2),
    outForDeliveryAt: after(placedAt, prep),
    deliveredAt: after(placedAt, prep + Math.max(travel, 1)),
    etaMinutes: prepMinutes + travel,
  };
}

async function findOrder(userId: string, orderId?: string) {
  if (orderId !== undefined && !isValidObjectId(orderId)) return null;
  return Order.findOne({ userId, ...(orderId && { _id: orderId }) }).sort({ placedAt: -1 });
}

async function view(o: NonNullable<Awaited<ReturnType<typeof findOrder>>>) {
  const now = new Date();
  const steps = [
    ['PLACED', o.placedAt],
    ['ACCEPTED', o.acceptedAt],
    ['PREPARING', o.preparingAt],
    ['OUT_FOR_DELIVERY', o.outForDeliveryAt],
    ['DELIVERED', o.deliveredAt],
  ] as const;
  const reached = steps.filter(([, at]) => at <= (o.cancelledAt ?? now));
  const timeline = [
    ...reached,
    ...(o.cancelledAt ? [['CANCELLED', o.cancelledAt] as const] : []),
  ].map(([status, at]) => ({ status, at: at.toISOString() }));
  const restaurant = await Restaurant.findById(o.restaurantId);

  return {
    orderId: o.id as string,
    status: timeline.at(-1)!.status,
    restaurantId: o.restaurantId,
    restaurantName: restaurant?.name ?? o.restaurantId,
    items: o.items.map((i) => ({
      dishId: i.dishId, name: i.name, quantity: i.quantity,
      unitPrice: i.unitPrice, lineTotal: i.unitPrice * i.quantity,
    })),
    itemTotal: o.total,
    deliveryAddress: o.address!.line,
    etaMinutes: o.etaMinutes,
    placedAt: o.placedAt.toISOString(),
    estimatedDeliveryAt: o.deliveredAt.toISOString(),
    cancellable: !o.cancelledAt && now < o.preparingAt,
    timeline,
  };
}

const notFound = () => new DomainError('ORDER_NOT_FOUND', 'No such order', 404);

export async function getOrder(userId: string, orderId?: string) {
  const order = await findOrder(userId, orderId);
  if (!order) throw notFound();
  return view(order);
}

export async function listOrders(userId: string) {
  const orders = await Order.find({ userId }).sort({ placedAt: -1 }).limit(20);
  return Promise.all(orders.map(view));
}

export async function cancelOrder(userId: string, orderId: string) {
  if (!isValidObjectId(orderId)) throw notFound();
  const now = new Date();
  const res = await Order.updateOne(
    { _id: orderId, userId, cancelledAt: null, preparingAt: { $gt: now } },
    { cancelledAt: now },
  );
  const order = await getOrder(userId, orderId);
  if (!res.modifiedCount) {
    throw new DomainError('NOT_CANCELLABLE', `Order is already ${order.status}`, 409);
  }
  return order;
}
