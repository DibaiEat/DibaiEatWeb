import { Router } from "express";
import { validate } from "../../common/middleware/validate.js";
import {
  addressParamsSchema,
  createAddressSchema,
  updateAddressSchema,
} from "./addresses.schemas.js";

/** Mounted at /v1/addresses (authenticated). */
export function createAddressesRouter({ addresses }) {
  const router = Router();

  router.get("/", async (req, res) => {
    res.json({ addresses: await addresses.list(req.token) });
  });

  router.post("/", validate("body", createAddressSchema), async (req, res) => {
    res.status(201).json({ address: await addresses.create(req.token, req.auth.id, req.body) });
  });

  router.patch(
    "/:addressId",
    validate("params", addressParamsSchema),
    validate("body", updateAddressSchema),
    async (req, res) => {
      res.json({
        address: await addresses.update(req.token, req.auth.id, req.params.addressId, req.body),
      });
    },
  );

  router.delete("/:addressId", validate("params", addressParamsSchema), async (req, res) => {
    await addresses.remove(req.token, req.params.addressId);
    res.status(204).end();
  });

  return router;
}
