import { prisma } from "../database/client.js";

export class IdempotencyService {
  /**
   * Find an existing order by intentId or receipt before attempting order creation.
   */
  static async findExistingOrder(intentId: string, receipt?: string) {
    const existing = await prisma.order.findFirst({
      where: {
        OR: [
          { intentId: intentId },
          ...(receipt ? [{ receipt: receipt }] : []),
        ],
      },
    });

    return existing;
  }
}
