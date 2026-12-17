import { z } from "zod";
import { validateTiers } from "./group-buy";

const toman = z.number().int().min(1).max(2_000_000_000);

/**
 * Validated input for creating a group purchase (used by the seed script now and by the
 * seller dashboard later). Business rules live here so every entry point shares them.
 */
export const groupBuyInputSchema = z
  .object({
    minTotalQuantity: z.number().int().min(1).max(1_000_000),
    maxTotalQuantity: z.number().int().min(1).max(1_000_000).nullable().default(null),
    minPerBuyer: z.number().int().min(1).default(1),
    maxPerBuyer: z.number().int().min(1).nullable().default(null),
    startsAt: z.date(),
    endsAt: z.date(),
    shippingFeeToman: z.number().int().min(0).max(2_000_000_000).default(0),
    deliveryDaysMin: z.number().int().min(0).max(365).nullable().default(null),
    deliveryDaysMax: z.number().int().min(0).max(365).nullable().default(null),
    coverage: z.string().trim().max(120).nullable().default(null),
    referencePriceToman: toman.nullable().default(null),
    tiers: z.array(z.object({ minQuantity: z.number().int(), unitPriceToman: z.number().int() })).min(1).max(8),
  })
  .superRefine((value, ctx) => {
    if (value.endsAt.getTime() <= value.startsAt.getTime()) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "endsAt must be after startsAt" });
    }
    if (value.maxTotalQuantity != null && value.maxTotalQuantity < value.minTotalQuantity) {
      ctx.addIssue({ code: "custom", path: ["maxTotalQuantity"], message: "max must be >= min" });
    }
    if (value.maxPerBuyer != null && value.maxPerBuyer < value.minPerBuyer) {
      ctx.addIssue({ code: "custom", path: ["maxPerBuyer"], message: "max per buyer must be >= min per buyer" });
    }
    if ((value.deliveryDaysMin == null) !== (value.deliveryDaysMax == null)) {
      ctx.addIssue({ code: "custom", path: ["deliveryDaysMax"], message: "set both delivery days or neither" });
    } else if (value.deliveryDaysMin != null && value.deliveryDaysMax != null && value.deliveryDaysMin > value.deliveryDaysMax) {
      ctx.addIssue({ code: "custom", path: ["deliveryDaysMax"], message: "delivery max must be >= min" });
    }
    for (const error of validateTiers(value.tiers, { maxTotalQuantity: value.maxTotalQuantity })) {
      ctx.addIssue({ code: "custom", path: ["tiers"], message: error });
    }
  });

export type GroupBuyInput = z.infer<typeof groupBuyInputSchema>;
