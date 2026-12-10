const { handleRequest } = require("../apps/api/dist/vercel-app.js");

module.exports = (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/tstaff") {
    const route = url.searchParams.get("__tstaff_route");
    if (!route) {
      res.statusCode = 404;
      res.end();
      return;
    }
    url.searchParams.delete("__tstaff_route");
    url.pathname = `/api/v1/${route}`;
    req.url = url.pathname + url.search;
  }
  return handleRequest(req, res);
};
