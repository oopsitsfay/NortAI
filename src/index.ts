// Vercel zero-configuration Hono entrypoint.
// Direct `hono` import + default export lets Vercel's Hono preset serve all routes on Fluid Compute.
import { Hono } from "hono";
import { createNortaiRuntime } from "./bootstrap";

const runtime = createNortaiRuntime();
const service = runtime.service;

const app = new Hono();
app.route("/", runtime.app);

export { app, service };
export default app;
