import { prisma } from "../database/client.js";

export class FailureSimulator {
  static async isFailureModeActive(): Promise<boolean> {
    try {
      const state = await prisma.demoState.findUnique({
        where: { id: "default" },
      });
      return state?.failureMode || false;
    } catch {
      return false;
    }
  }

  static async setFailureMode(enabled: boolean): Promise<boolean> {
    const updated = await prisma.demoState.upsert({
      where: { id: "default" },
      update: { failureMode: enabled },
      create: { id: "default", failureMode: enabled },
    });
    return updated.failureMode;
  }
}
