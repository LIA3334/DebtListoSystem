const express = require("express");
// Local wrapper for Express 4 async route errors; does not change the Express global.
module.exports = function router() {
  const r = express.Router();
  for (const method of ["get", "post", "put", "patch", "delete"]) {
    const register = r[method].bind(r);
    r[method] = (url, ...handlers) =>
      register(
        url,
        ...handlers.map(
          (fn) => (req, res, next) =>
            Promise.resolve()
              .then(() => fn(req, res, next))
              .catch(next),
        ),
      );
  }
  return r;
};
