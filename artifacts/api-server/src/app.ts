import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { portalRouter } from './routes/portal';
import { securityHeaders } from '@workspace/db/security-headers';

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use((_req, res, next) => {
  for (const [name, value] of Object.entries(securityHeaders(process.env.NODE_ENV !== 'production')))
    res.setHeader(name, value);
  next();
});
app.use('/api/v1', portalRouter);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
