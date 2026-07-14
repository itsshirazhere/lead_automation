import { fastifyTRPCPlugin } from "@trpc/server/adapters/fastify";
import Fastify from "fastify";
import { appRouter } from "./trpc/router.js";
import { logger } from "./logger.js";

const server = Fastify({ logger: false });

await server.register(fastifyTRPCPlugin, {
  prefix: "/trpc",
  trpcOptions: { router: appRouter },
});

const port = Number(process.env.PORT ?? 4000);

server
  .listen({ port, host: "127.0.0.1" })
  .then(() => {
    logger.info(`server listening on http://127.0.0.1:${port}`);
    // eslint-disable-next-line no-console
    console.log(`Server listening on http://127.0.0.1:${port}`);
  })
  .catch((err) => {
    logger.error(err, "failed to start server");
    process.exit(1);
  });
